import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { parse } from 'yaml';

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

it('reuses the same run’s build when only the failed jobs are rerun', () => {
  interface Step {
    uses?: string;
    with?: { name?: string; overwrite?: boolean; 'run-id'?: string };
  }
  const { jobs } = parse(read('.github/workflows/ci.yml')) as {
    jobs: Record<'build' | 'site', { steps: Step[] }>;
  };
  const upload = jobs.build.steps.find((step) =>
    step.uses?.startsWith('actions/upload-artifact@')
  );
  const download = jobs.site.steps.find((step) =>
    step.uses?.startsWith('actions/download-artifact@')
  );

  expect(upload?.with?.name).toMatch(/^[\w-]+$/);
  expect(download?.with?.name).toBe(upload?.with?.name);
  expect(download?.with?.['run-id']).toBeUndefined();
  expect(upload?.with?.overwrite).toBe(true);
});

it('waits for a successful build through Actions without polling the jobs API', () => {
  const { jobs } = parse(read('.github/workflows/ci.yml')) as {
    jobs: { site: { needs?: string; steps: { run?: string }[] } };
  };

  expect(jobs.site.needs).toBe('build');
  for (const step of jobs.site.steps) {
    expect(step.run ?? '').not.toMatch(/\bgh\s+api\b/);
  }
});
