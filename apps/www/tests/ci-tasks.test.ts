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
    with?: {
      name?: string;
      overwrite?: boolean;
      pattern?: string;
      'merge-multiple'?: boolean;
      'run-id'?: string;
    };
  }
  const { jobs } = parse(read('.github/workflows/ci.yml')) as {
    jobs: {
      build: { steps: Step[] };
      site: {
        steps: Step[];
        strategy: {
          matrix: { include: { tasks: string; 'content-data'?: boolean }[] };
        };
      };
    };
  };
  const uploads = jobs.build.steps.filter((step) =>
    step.uses?.startsWith('actions/upload-artifact@')
  );
  const download = jobs.site.steps.find((step) =>
    step.uses?.startsWith('actions/download-artifact@')
  );

  expect(uploads.map((step) => step.with?.name)).toEqual([
    'ci-site',
    'ci-site-data'
  ]);
  expect(download?.with?.pattern).toBe(
    "${{ matrix.content-data && 'ci-site{,-data}' || 'ci-site' }}"
  );
  expect(download?.with?.['merge-multiple']).toBe(true);
  expect(download?.with?.['run-id']).toBeUndefined();
  for (const step of uploads) expect(step.with?.overwrite).toBe(true);

  const packTasks = jobs.site.strategy.matrix.include
    .filter((job) => job['content-data'])
    .map((job) => job.tasks);
  expect(packTasks.toSorted()).toEqual([
    'check:extensions',
    'check:infobox',
    'check:wiki',
    'check:wikilinks'
  ]);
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
