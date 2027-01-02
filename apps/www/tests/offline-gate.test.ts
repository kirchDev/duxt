import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import {
  changedOfflinePaths,
  ciGatePlan,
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

it('selects only the affected tasks for a change to an unrelated workflow', () => {
  const plan = ciGatePlan(['.github/workflows/release.yml']);
  expect(Object.keys(plan).toSorted()).toEqual(chained.toSorted());
  expect(
    Object.keys(plan)
      .filter((task) => plan[task])
      .toSorted()
  ).toEqual(['check:security', 'format', 'test']);
});

it.each([
  '.github/workflows/ci.yml',
  'scripts/ci-tasks.sh',
  'scripts/ci-content-key.sh',
  'scripts/ci-manifest.ts',
  'scripts/offline-gate.ts',
  'scripts/ci-plan.ts'
])('runs the complete CI chain when %s changes', (path) => {
  const plan = ciGatePlan([path]);
  expect(chained.filter((task) => plan[task])).toEqual(chained);
});

it.each([
  ['standalone unit test', ['packages/duxt/tests/path.test.ts'], []],
  [
    'site documentation',
    ['docs/index.md'],
    [
      'build:app',
      'check:a11y',
      'check:seo',
      'check:images',
      'check:keyboard',
      'check:overflow',
      'check:interactive',
      'check:extensions',
      'check:wiki',
      'check:wikilinks',
      'check:infobox'
    ]
  ],
  [
    'site fixture',
    ['apps/www/fixtures/wiki-fixture/docs/target.md'],
    [
      'build:app',
      'check:a11y',
      'check:deploy-determinism',
      'check:seo',
      'check:images',
      'check:keyboard',
      'check:overflow',
      'check:interactive',
      'check:extensions',
      'check:wiki',
      'check:wikilinks',
      'check:infobox'
    ]
  ],
  [
    'split Workers redirect check',
    ['apps/www/scripts/check-split-redirects.ts'],
    ['check:split-redirects']
  ],
  [
    'interface locales check',
    ['apps/www/scripts/check-locales.ts'],
    ['check:locales']
  ],
  [
    'surfaces the interface locales check asks',
    ['apps/www/scripts/locale-surfaces.ts'],
    ['check:locales']
  ],
  [
    'Worker output comparison change',
    ['apps/www/scripts/compare-deploy-output.ts'],
    ['check:deploy-determinism']
  ],
  [
    'deployment workflow change',
    ['.github/workflows/deploy.yml'],
    ['check:deploy-determinism']
  ],
  [
    'split Workers build workflow change',
    ['.github/workflows/duxt-build.yml'],
    ['check:deploy-determinism']
  ],
  [
    'mixed checks',
    [
      'apps/www/scripts/check-keyboard.ts',
      'packages/duxt/scripts/static-export-fixture/docs/index.md'
    ],
    ['build:app', 'check:keyboard', 'check:static-export']
  ],
  ...['staged-content-pack', 'content-pack-fixtures', 'ci-content-pack'].map(
    (name) =>
      [
        `shared site check helper ${name}`,
        [`apps/www/scripts/${name}.ts`],
        [
          'build:app',
          'check:extensions',
          'check:infobox',
          'check:wiki',
          'check:wikilinks'
        ]
      ] as [string, string[], string[]]
  ),
  [
    'consumer prerender fixture',
    ['packages/duxt/scripts/consumer-prerender.ts'],
    ['check:consumer']
  ],
  [
    'static export icon check',
    ['packages/duxt/scripts/static-export-icons.ts'],
    ['check:static-export']
  ],
  [
    'static export language check',
    ['packages/duxt/scripts/reader-language.ts'],
    ['check:static-export']
  ],
  [
    'shared consumer helper',
    ['packages/duxt/scripts/consumer-site.ts'],
    ['check:consumer', 'check:static-export']
  ]
])(
  'selects the CI-only work affected by a %s',
  (_scenario, paths, expected) => {
    const plan = ciGatePlan(paths);
    expect(plan['check:security']).toBe(true);
    expect(
      Object.keys(OFFLINE_EXCLUSIONS)
        .filter((task) => task !== 'check:security' && plan[task])
        .toSorted()
    ).toEqual(expected.toSorted());
  }
);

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

it.each([
  ['skills/duxt/examples/new-page.md', ['check:skill']],
  [
    'skills/duxt/references/components.md',
    ['check:skill-references', 'check:skill']
  ],
  ['skills/duxt/SKILL.md', ['test', 'check:skill']]
])(
  'checks shipped skill Markdown without formatting or building the site (%s)',
  (path, tasks) => {
    const paths = [path];
    expect(offlineGatePlan(paths).run).toEqual(tasks);
    expect(ciGatePlan(paths)['check:skill']).toBe(true);
    expect(ciGatePlan(paths)['build:app']).toBe(false);
  }
);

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

it('requires a layer change in the PR that changes the reusable workflow', () => {
  const root = mkdtempSync(join(tmpdir(), 'duxt-release-credit-'));
  try {
    const { env, git } = gitFixture(root);
    git('config', 'user.name', 'Release fixture');
    git('config', 'user.email', 'release@example.com');
    const commit = (path: string, value: string) => {
      const file = join(root, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, value);
      git('add', path);
      git('commit', '-m', 'fix: update fixture');
      return git('rev-parse', 'HEAD').toString().trim();
    };
    const workflow = '.github/workflows/duxt-build.yml';
    const layerFile = 'packages/duxt/actions/deploy/action.yml';
    const fork = commit(workflow, 'name: Build\n');
    const base = commit(layerFile, 'name: Publish on base\n');
    git('switch', '--detach', fork);
    const otherPackage = commit('packages/duxt-gallery/package.json', '{}\n');
    const workflowOnly = commit(workflow, 'name: Build and verify\n');
    const withLayer = commit(layerFile, 'name: Publish on head\n');
    const check = (head: string) =>
      spawnSync(
        process.execPath,
        [
          fileURLToPath(
            new URL(
              '../../../packages/duxt/scripts/check-deploy-release.ts',
              import.meta.url
            )
          ),
          base,
          head
        ],
        { cwd: root, env, encoding: 'utf8' }
      );

    const rejected = check(workflowOnly);
    expect(rejected.status).toBe(1);
    expect(rejected.stderr).toContain(
      'Changes to .github/workflows/duxt-build.yml need a related change under packages/duxt/'
    );
    expect(check(withLayer).status).toBe(0);
    expect(check(otherPackage).status).toBe(0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('plans from the event revisions, counting both sides of a rename and a deletion', () => {
  const root = mkdtempSync(join(tmpdir(), 'duxt-ci-diff-'));
  try {
    const { env, git } = gitFixture(root);
    const commit = (message: string) => {
      git('add', '-A');
      git(
        '-c',
        'user.name=CI fixture',
        '-c',
        'user.email=ci@example.com',
        'commit',
        '-m',
        message
      );
      return git('rev-parse', 'HEAD').toString().trim();
    };
    const headDir = 'apps/www/scripts';
    mkdirSync(join(root, headDir), { recursive: true });
    writeFileSync(join(root, headDir, 'check-images.ts'), 'export {};\n');
    writeFileSync(join(root, headDir, 'check-seo.ts'), 'export {};\n');
    const fork = commit('common revision');
    mkdirSync(join(root, 'docs'));
    writeFileSync(join(root, 'docs/index.md'), '# Base-only change\n');
    const base = commit('advance base');
    git('switch', '--detach', fork);
    git('mv', `${headDir}/check-images.ts`, `${headDir}/check-keyboard.ts`);
    git('rm', `${headDir}/check-seo.ts`);
    const head = commit('change the checks');
    git('switch', '--detach', base);

    const plan = (target: string, from = base, to = head) =>
      JSON.parse(
        execFileSync(
          process.execPath,
          [
            fileURLToPath(
              new URL('../../../scripts/ci-plan.ts', import.meta.url)
            ),
            target,
            from,
            to
          ],
          { cwd: root, env, encoding: 'utf8' }
        )
      ) as Record<string, boolean>;
    const selected = plan('dev');
    expect(
      Object.keys(OFFLINE_EXCLUSIONS)
        .filter((task) => selected[task])
        .toSorted()
    ).toEqual([
      'build:app',
      'check:images',
      'check:keyboard',
      'check:security',
      'check:seo'
    ]);
    for (const full of [
      plan('main'),
      plan('dev', '0'.repeat(40)),
      plan('dev', base, base)
    ]) {
      expect(
        Object.keys(full)
          .filter((task) => full[task])
          .toSorted()
      ).toEqual(chained.toSorted());
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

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

it('exposes the offline gate as the default verification script', () => {
  const { scripts } = JSON.parse(read('package.json'));
  expect(scripts.verify).toBe('pnpm check:offline');
  expect(scripts['check:offline']).toBe('node scripts/check-offline.ts');
});

it
  .skipIf(process.platform === 'win32')
  .each(['CHANGELOG.md', 'skills/duxt/references/pages.md'])(
  'reports a broken browser as unavailable for a change to %s',
  (path) => {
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
      const changed = join(repository, path);
      mkdirSync(dirname(changed), { recursive: true });
      writeFileSync(changed, '# Candidate change\n');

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

it.each([
  'skills/duxt/SKILL.md',
  'skills/upgrade-duxt/SKILL.md',
  'skills/upgrade-duxt/upgrades/0.29.0.md',
  '.changeset/upgrade-guide.md',
  'bumpthis.toml'
])('runs the tests that read %s when it changes', (path) => {
  expect(offlineGatePlan([path]).run).toContain('test');
  expect(ciGatePlan([path]).test).toBe(true);
});
