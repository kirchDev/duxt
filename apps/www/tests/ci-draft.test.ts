import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { ciGatePlan } from '../../../scripts/offline-gate.ts';
import { render, runJobs, type Context, type Job } from './workflow-run';
import { findDraftVerification } from '../../../scripts/ci-draft.ts';

const candidate = {
  repository: 91,
  pull: 23,
  head: 'head',
  baseRef: 'dev',
  base: 'base',
  merge: 'merge',
  fingerprint: 'inputs'
};
const plan: Record<string, boolean> = {
  lint: true,
  'check:security': true,
  'build:app': false
};
const pull = {
  number: 23,
  base: { ref: 'dev', sha: 'base', repo: { id: 91 } },
  head: { sha: 'head', repo: { id: 91 } },
  state: 'open',
  draft: false,
  merge_commit_sha: 'merge'
};
const run = {
  id: 123,
  display_title: 'Dev draft CI #23 at merge',
  event: 'pull_request',
  path: '.github/workflows/ci.yml',
  head_sha: 'head',
  repository: { id: 91 },
  head_repository: { id: 91 },
  pull_requests: [pull],
  run_attempt: 1,
  status: 'completed',
  conclusion: 'success'
};
const jobs = ['CI / Plan', 'CI / Static', 'CI / Security', 'CI / Gate'].map(
  (name) => ({
    name,
    status: 'completed',
    conclusion: 'success',
    steps: [{ name: 'Draft verification inputs inputs', conclusion: 'success' }]
  })
);

function check({
  subject = candidate,
  prior = run,
  current = pull,
  priorJobs = jobs,
  selected = plan,
  waits = 0,
  readable = true
} = {}) {
  let ticks = 0;
  const paths: string[] = [];
  const result = findDraftVerification(
    subject,
    selected,
    async (path) => {
      paths.push(path);
      if (!readable) throw new Error('API unavailable');
      if (path === 'pulls/23') return current;
      if (path.startsWith('actions/workflows/ci.yml/runs?')) {
        return {
          workflow_runs: prior.id
            ? [waits ? { ...prior, status: 'in_progress' } : prior]
            : []
        };
      }
      if (path === 'actions/runs/123') {
        return ticks < waits ? { ...prior, status: 'in_progress' } : prior;
      }
      if (path === 'actions/runs/123/attempts/1/jobs?per_page=100') {
        return { total_count: priorJobs.length, jobs: priorJobs };
      }
      throw new Error(`Unexpected API request ${path}`);
    },
    async () => ++ticks <= 2
  );
  return { result, paths, ticks: () => ticks };
}

it('reuses completed verification when the draft-only plan skips the readiness coordinator', async () => {
  const priorJobs = [
    ...jobs,
    {
      name: 'CI / Supersede draft',
      status: 'completed',
      conclusion: 'skipped',
      steps: []
    }
  ];
  await expect(check({ priorJobs }).result).resolves.toBe(123);
});

it('reuses the full starter draft job inventory and rejects any unexpected skip', async () => {
  const root = new URL('../../../', import.meta.url);
  const { jobs: workflow } = parse(
    readFileSync(new URL('.github/workflows/ci.yml', root), 'utf8')
  );
  const selected = ciGatePlan(['starters/default/package.json']);
  const context = {
    vars: {},
    github: {
      event_name: 'pull_request',
      base_ref: 'dev',
      event: { action: 'synchronize', pull_request: { ...pull, draft: true } }
    }
  };
  const outputs = { selected: JSON.stringify(selected) };
  const pack = render(workflow.plan.outputs.pack, {
    steps: { plan: { outputs } }
  });
  const needs = runJobs(workflow, context, {
    plan: { ...outputs, pack, 'draft-run': '' }
  });
  const starters = readdirSync(new URL('starters/', root))
    .filter((name) =>
      existsSync(new URL(`starters/${name}/package.json`, root))
    )
    .map((name) => ({ path: `starters/${name}` }));
  type Matrix = { include?: Context[]; app?: string[] };
  const priorJobs = Object.entries(
    workflow as Record<string, Job & { strategy?: { matrix: Matrix } }>
  ).flatMap(([id, job]) => {
    const conclusion = needs[id]!.result;
    const entry = (name: string) => ({
      name,
      status: 'completed',
      conclusion,
      steps: id === 'plan' ? jobs[0]!.steps : []
    });
    if (conclusion === 'skipped') return [entry(job.name!)];
    const matrix = job.strategy?.matrix;
    const rows =
      id === 'starter'
        ? starters
        : (matrix?.include ?? matrix?.app?.map((app) => ({ app })) ?? [{}]);
    return rows.map((row) =>
      entry(render(job.name, { ...context, needs, matrix: row }))
    );
  });
  expect(
    priorJobs.some((job) => job.name === 'CI / Starter (starters/default)')
  ).toBe(true);
  expect(
    priorJobs
      .filter((job) => job.conclusion === 'skipped')
      .map((job) => job.name)
  ).toEqual([
    'CI / Supersede draft',
    'CI / Build (pack)',
    'CI / Prepare ${{ matrix.name }}'
  ]);
  await expect(check({ priorJobs, selected }).result).resolves.toBe(123);
  for (const job of priorJobs) {
    const conclusion = job.conclusion === 'skipped' ? 'failure' : 'skipped';
    const changed = priorJobs.map((row) =>
      row === job ? { ...row, conclusion } : row
    );
    await expect(
      check({ priorJobs: changed, selected }).result,
      job.name
    ).resolves.toBeUndefined();
  }
});

it('waits for matching draft verification to finish within the wait budget', async () => {
  const pending = check({ waits: 2 });
  await expect(pending.result).resolves.toBe(123);
  expect(pending.ticks()).toBe(2);
  const expired = check({ waits: 4 });
  await expect(expired.result).resolves.toBeUndefined();
  expect(expired.paths).not.toContain(
    'actions/runs/123/attempts/1/jobs?per_page=100'
  );
});

it('reuses the draft of an inner stack layer only while its trunk is dev', async () => {
  const subject = { ...candidate, baseRef: 'layer-1' };
  const layer = { ...pull, base: { ...pull.base, ref: 'layer-1' } };
  // The pull requests of a run carry no stack.
  const prior = { ...run, pull_requests: [layer] };
  const onto = (ref: string) => ({ ...layer, stack: { base: { ref } } });
  await expect(
    check({ subject, prior, current: onto('dev') }).result
  ).resolves.toBe(123);
  await expect(
    check({ subject, prior, current: onto('main') }).result
  ).resolves.toBeUndefined();
  await expect(
    check({ subject, prior, current: layer }).result
  ).resolves.toBeUndefined();
});

it('takes the fresh path without waiting for an ineligible active draft', async () => {
  const active = check({
    selected: { ...plan, 'build:app': true },
    waits: 2
  });
  await expect(active.result).resolves.toBeUndefined();
  expect(active.paths).toEqual([]);
  expect(active.ticks()).toBe(0);
});

it.each([
  ['first ready run', { prior: { ...run, id: 0 } }],
  ['another repository', { prior: { ...run, repository: { id: 92 } } }],
  [
    'another PR',
    { prior: { ...run, pull_requests: [{ ...pull, number: 24 }] } }
  ],
  ['another run attempt', { prior: { ...run, run_attempt: 2 } }],
  ['new head', { prior: { ...run, head_sha: 'new-head' } }],
  [
    'changed base',
    { current: { ...pull, base: { ...pull.base, sha: 'new-base' } } }
  ],
  [
    'changed merge revision',
    { current: { ...pull, merge_commit_sha: 'new-merge' } }
  ],
  [
    'main or promotion PR',
    { current: { ...pull, base: { ...pull.base, ref: 'main' } } }
  ],
  ['direct push', { prior: { ...run, event: 'push' } }],
  [
    'readied PR prior run',
    { prior: { ...run, display_title: 'CI | Ordinary PR' } }
  ],
  ['failed draft run', { prior: { ...run, conclusion: 'failure' } }],
  ['cancelled draft run', { prior: { ...run, conclusion: 'cancelled' } }],
  [
    'skipped Gate',
    {
      priorJobs: jobs.map((job) =>
        job.name === 'CI / Gate' ? { ...job, conclusion: 'skipped' } : job
      )
    }
  ],
  [
    'missing Security job',
    { priorJobs: jobs.filter(({ name }) => name !== 'CI / Security') }
  ],
  [
    'different plan, workflow or tree fingerprint',
    {
      priorJobs: jobs.map((job) => ({
        ...job,
        steps: [
          { name: 'Draft verification inputs other', conclusion: 'success' }
        ]
      }))
    }
  ],
  ['unreadable evidence', { readable: false }],
  [
    'selected check with mutable sources',
    { selected: { ...plan, 'build:app': true } }
  ]
] as const)('uses fresh verification for %s', async (_label, options) => {
  await expect(check(options).result).resolves.toBeUndefined();
});
