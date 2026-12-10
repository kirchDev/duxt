import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import {
  changedOfflinePaths,
  OFFLINE_BASE,
  offlineGatePlan,
  OFFLINE_EXCLUSIONS,
  OFFLINE_STEPS
} from '../../../scripts/offline-gate';

const read = (path: string) =>
  readFileSync(
    fileURLToPath(new URL(`../../../${path}`, import.meta.url)),
    'utf8'
  );

const chained = (JSON.parse(read('package.json')).scripts.check as string)
  .split('&&')
  .map((part) => part.trim().replace(/^pnpm /, ''));

it('skips unrelated tasks with reasons for a policy-only change', () => {
  const plan = offlineGatePlan(['.codex/rules/default.rules']);
  expect(plan.run).toEqual(['check:policy']);
  expect(plan.skipped).toHaveProperty(
    'lint',
    expect.stringContaining('changed')
  );
  expect(plan.skipped).toHaveProperty(
    'build:app',
    OFFLINE_EXCLUSIONS['build:app']
  );
  expect(Object.keys(plan.skipped).toSorted()).toEqual(
    chained.filter((task) => task !== 'check:policy').toSorted()
  );
});

it.each([
  '.babelrc',
  'review-example.json5',
  'review-example.markdown',
  'tooling/Jakefile',
  'settings.code-workspace',
  'page.xht',
  '.prettierignore'
])('checks formatting when only %s changes', (path) => {
  expect(offlineGatePlan([path]).run).toEqual(['format']);
});

function gitFixture(root: string) {
  const env = {
    ...process.env,
    GIT_DIR: join(root, '.git'),
    GIT_WORK_TREE: root
  };
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'commit.gpgsign=false', ...args], {
      cwd: root,
      env,
      stdio: 'pipe'
    });
  git('init', '--quiet', '--template=');
  return { env, git };
}

it('selects tasks from changes since dev, including a deletion and an untracked file', () => {
  const root = mkdtempSync(join(tmpdir(), 'duxt-offline-diff-'));
  try {
    const { git } = gitFixture(root);
    writeFileSync(join(root, 'removed.ts'), 'export {};\n');
    git('add', 'removed.ts');
    git(
      '-c',
      'user.name=Offline gate test',
      '-c',
      'user.email=offline@example.com',
      'commit',
      '-m',
      'fixture'
    );
    expect(changedOfflinePaths(root)).toBeUndefined();
    git('update-ref', OFFLINE_BASE, 'HEAD');
    git('rm', 'removed.ts');
    git(
      '-c',
      'user.name=Offline gate test',
      '-c',
      'user.email=offline@example.com',
      'commit',
      '-m',
      'remove file on candidate branch'
    );
    writeFileSync(join(root, 'new.yml'), 'fixture: true\n');
    expect(changedOfflinePaths(root)?.sort()).toEqual([
      'new.yml',
      'removed.ts'
    ]);
    expect(offlineGatePlan(changedOfflinePaths(root)).run).toEqual([
      'lint',
      'format'
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('runs every task of `pnpm check` offline, in its order, or names why not', () => {
  const excluded = Object.keys(OFFLINE_EXCLUSIONS);

  expect(chained.length).toBeGreaterThan(10);
  // A stale exclusion names a task the chain no longer has, or one the gate runs.
  expect([...OFFLINE_STEPS, ...excluded].toSorted()).toEqual(
    chained.toSorted()
  );
  expect(OFFLINE_STEPS).toEqual(
    chained.filter((task) => !excluded.includes(task))
  );
  for (const [task, reason] of Object.entries(OFFLINE_EXCLUSIONS))
    expect(reason.trim(), `${task} is left out without a reason`).not.toBe('');
});

it('names the tags of the offline editions in `verifyRefs`, and the offline gate as `verify`', async () => {
  const { FEW_RELEASES } = await import('../app/site-sources');
  const config = JSON.parse(read('.tituskirch-skills.json'));
  expect(config.verify).toBe('pnpm check:offline');
  expect(config.verifyRefs).toEqual([
    OFFLINE_BASE,
    ...FEW_RELEASES.map((tag) => `refs/tags/${tag}`)
  ]);
  expect(FEW_RELEASES).toEqual(['duxt@v0.15.0', 'v0.5.0']);
  expect(JSON.parse(read('package.json')).scripts['check:offline']).toBe(
    'node scripts/check-offline.ts'
  );
});

it.skipIf(process.platform === 'win32')(
  'reports a browser that cannot launch as unavailable before running any task',
  () => {
    const root = mkdtempSync(join(tmpdir(), 'duxt-offline-browser-'));
    try {
      const repository = join(root, 'repository');
      mkdirSync(repository);
      const { git, env } = gitFixture(repository);
      git(
        '-c',
        'user.name=Offline gate test',
        '-c',
        'user.email=offline@example.com',
        'commit',
        '--allow-empty',
        '-m',
        'fixture base'
      );
      git('update-ref', OFFLINE_BASE, 'HEAD');
      writeFileSync(join(repository, 'CHANGELOG.md'), '# Candidate change\n');

      const browser = join(root, 'chrome');
      writeFileSync(
        browser,
        '#!/bin/sh\necho "browser library is missing" >&2\nexit 127\n',
        {
          mode: 0o755
        }
      );
      writeFileSync(join(root, 'pnpm'), '#!/bin/sh\nexit 42\n', {
        mode: 0o755
      });

      const result = spawnSync(
        process.execPath,
        [
          fileURLToPath(
            new URL('../../../scripts/check-offline.ts', import.meta.url)
          )
        ],
        {
          env: {
            ...env,
            DUXT_BROWSER: browser,
            PATH: `${root}${delimiter}${process.env.PATH ?? ''}`
          },
          encoding: 'utf8',
          timeout: 45_000
        }
      );

      expect(result.stdout).toContain('selected tasks for 1 changed path(s)');
      expect(result.stderr).toContain('browser library is missing');
      expect(result.status).toBe(3);
      expect(result.stdout).not.toContain('check:offline ·');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
);
