import { readFileSync } from 'node:fs';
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
