import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const read = (path: string) =>
  readFileSync(
    fileURLToPath(new URL(`../../../${path}`, import.meta.url)),
    'utf8'
  );

it('runs every task of `pnpm check` in exactly one CI job', () => {
  const check: string = JSON.parse(read('package.json')).scripts.check;
  const chained = check
    .split('&&')
    .map((part) => part.trim().replace(/^pnpm /, ''));
  const assigned = [
    ...read('.github/workflows/ci.yml').matchAll(/^ +tasks: (.+)$/gm)
  ].flatMap((match) => match[1]!.split(' '));

  expect(chained.length).toBeGreaterThan(10);
  expect(assigned.toSorted()).toEqual(chained.toSorted());
});

it('makes the gate wait for every other CI job', () => {
  const jobs = read('.github/workflows/ci.yml').split(/^jobs:$/m)[1]!;
  const names = [...jobs.matchAll(/^ {2}([\w-]+):$/gm)].map(
    (match) => match[1]!
  );
  const needs = jobs.match(/^ {4}needs: \[(.+)\]$/m)![1]!.split(', ');
  expect([...needs, 'gate'].toSorted()).toEqual(names.toSorted());
  // The gate compares against one `success` per job it waits for.
  expect(jobs).toContain(`'${needs.map(() => 'success').join(' ')}'`);
});
