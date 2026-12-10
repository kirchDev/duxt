import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import {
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
  expect(config.verifyRefs).toEqual(
    FEW_RELEASES.map((tag) => `refs/tags/${tag}`)
  );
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
            ...process.env,
            DUXT_BROWSER: browser,
            PATH: `${root}${delimiter}${process.env.PATH ?? ''}`
          },
          encoding: 'utf8',
          timeout: 45_000
        }
      );

      expect(result.stderr).toContain('browser library is missing');
      expect(result.status).toBe(3);
      expect(result.stdout).not.toContain('check:offline ·');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
);
