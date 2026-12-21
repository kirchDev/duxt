import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

it('assigns every test, fixture and browser part exactly once', () => {
  const { jobs } = parse(read('.github/workflows/ci.yml'));
  const matrix = [
    ...jobs.independent.strategy.matrix.include,
    ...jobs.site.strategy.matrix.include
  ] as {
    tasks?: string;
    'part-of'?: string;
    part?: string;
  }[];
  const actual = matrix
    .filter((row) => row.part || row['part-of'])
    .map((row) => [row.tasks ?? row['part-of'], row.part]);
  expect(actual).toEqual([
    ...['workspace', 'layer', 'pack'].map((part) => ['test', part]),
    ...['consumer', 'ordinary', 'undeclared', 'seeded', 'single', 'double'].map(
      (part) => ['check:consumer', part]
    ),
    ...['minimal', 'separate'].map((part) => ['check:skill', part]),
    ...[
      'node',
      'no_prefix',
      'prefix_except_default',
      'prefix_and_default',
      'unconfigured',
      'tolerated',
      'compare'
    ].map((part) => ['check:static-export', part]),
    ...['first', 'second'].map((part) => ['check:deploy-determinism', part]),
    ...['wide', 'centred'].map((part) => ['check:overflow', part]),
    ...['navigation', 'wiki', 'documentation', 'components', 'interface'].map(
      (part) => ['check:interactive', part]
    )
  ]);
});

it('uses the same Node release for outputs whose build ID includes process.version', () => {
  const { jobs } = parse(read('.github/workflows/ci.yml'));
  for (const job of [jobs.plan, jobs.independent, jobs.build, jobs.site]) {
    const setup = job.steps.find((step: { uses?: string }) =>
      step.uses?.startsWith('actions/setup-node@')
    );
    expect(setup?.with?.['node-version-file']).toBe('.nvmrc');
    expect(setup?.with?.['node-version']).toBeUndefined();
  }
});

it('requires non-empty matching outputs from every comparison job', () => {
  const { jobs } = parse(read('.github/workflows/ci.yml'));
  const outputs = jobs.independent.strategy.matrix.include
    .filter((job: { compare?: boolean }) => job.compare)
    .map((job: { part: string }) => job.part);
  expect(outputs.toSorted()).toEqual([
    'double',
    'first',
    'second',
    'seeded',
    'single'
  ]);
  const gate = jobs.gate.steps
    .map((step: { run?: string }) => step.run)
    .join('\n');
  expect(gate).toContain('test -s first.txt');
  expect(gate).toContain('diff -u first.txt second.txt');
  expect(gate).toContain('test -s seeded.txt');
  expect(gate).toContain('diff -u seeded.txt single.txt');
  expect(gate).toContain('diff -u seeded.txt double.txt');
});

it('cancels only draft verification for the same merge revision before fresh checks', () => {
  const { concurrency, jobs } = parse(read('.github/workflows/ci.yml'));
  expect(concurrency.group.replace(/\s+/g, ' ')).toBe(
    'ci-${{ github.event.pull_request.number || github.ref }}${{ ' +
      "github.base_ref == 'dev' && github.event.pull_request.draft " +
      "&& vars.DUXT_REUSE_DRAFT_CI != 'false' && format('-draft-{0}', github.sha) || '' }}"
  );
  expect(concurrency['cancel-in-progress']).toBe(true);

  const cancel = jobs['supersede-draft'];
  expect(cancel.needs).toBe('plan');
  expect(cancel.if).toContain("needs.plan.outputs.draft-run == ''");
  expect(cancel.if).toContain('!github.event.pull_request.draft');
  expect(cancel.concurrency).toEqual({
    group: 'ci-${{ github.event.pull_request.number }}-draft-${{ github.sha }}',
    'cancel-in-progress': true
  });
  for (const job of [jobs.independent, jobs.build, jobs.starter]) {
    expect(job.needs).toContain('supersede-draft');
    expect(job.if).toContain("needs.supersede-draft.result == 'success'");
  }
});

it('rejects starter smoke paths that can resolve to the home page', () => {
  const { jobs } = parse(read('.github/workflows/ci.yml')) as {
    jobs: { starter: { steps: { id?: string; run?: string }[] } };
  };
  const validation = jobs.starter.steps.find(({ id }) => id === 'smoke-route')!;
  const root = mkdtempSync(join(tmpdir(), 'duxt-starter-route-'));
  try {
    const starter = join(root, 'starters', 'fixture');
    const output = join(root, 'output');
    mkdirSync(starter, { recursive: true });
    const check = (smokeRoute: string) => {
      writeFileSync(
        join(starter, 'package.json'),
        JSON.stringify({ config: { smokeRoute } })
      );
      return spawnSync(
        'bash',
        ['-e', '-o', 'pipefail', '-c', validation.run!],
        {
          encoding: 'utf8',
          env: { ...process.env, STARTER: starter, GITHUB_OUTPUT: output }
        }
      );
    };

    for (const route of [
      '/',
      '/.',
      '//',
      '/./',
      '/index',
      '/index/',
      '/%69ndex',
      '/%2e',
      '/docs/..',
      '/docs//start',
      '/docs?x'
    ]) {
      const result = check(route);
      expect(result.status, route).toBe(1);
      expect(result.stderr, route).toContain(
        'config.smokeRoute must be a canonical non-root content path'
      );
    }
    const result = check('/getting-started');
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(output, 'utf8')).toBe('route=/getting-started\n');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('requires current verification or a proven draft run at the gate', () => {
  const { jobs } = parse(read('.github/workflows/ci.yml')) as {
    jobs: { gate: { needs: string[]; steps: { run: string }[] } };
  };
  const { needs, steps } = jobs.gate;
  expect([...needs, 'gate'].toSorted()).toEqual(Object.keys(jobs).toSorted());

  const root = mkdtempSync(join(tmpdir(), 'duxt-ci-gate-'));
  try {
    const summary = join(root, 'summary');
    const gate = (env: Record<string, string>) =>
      spawnSync('bash', ['-e', '-o', 'pipefail', '-c', steps[0]!.run], {
        env: {
          ...process.env,
          GITHUB_SERVER_URL: 'https://github.com',
          GITHUB_REPOSITORY: 'kirchDev/duxt',
          GITHUB_STEP_SUMMARY: summary,
          PLAN_RESULT: 'success',
          SECURITY_RESULT: 'success',
          FRESH_RESULTS: 'success success success success',
          DRAFT_RUN: '',
          ...env
        },
        encoding: 'utf8'
      });
    expect(gate({}).status).toBe(0);
    expect(
      gate({ FRESH_RESULTS: 'success success success skipped' }).status
    ).toBe(1);
    const reuse = {
      DRAFT_RUN: '123',
      FRESH_RESULTS: 'skipped skipped skipped skipped'
    };
    expect(gate(reuse).status).toBe(0);
    expect(readFileSync(summary, 'utf8')).toContain('/actions/runs/123');
    expect(gate({ ...reuse, SECURITY_RESULT: 'skipped' }).status).toBe(1);
    expect(gate({ ...reuse, PLAN_RESULT: 'failure' }).status).toBe(1);
    expect(gate({ ...reuse, DRAFT_RUN: 'garbage' }).status).toBe(1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('passes only selected tasks from an independent matrix row and rejects a missing task flag', () => {
  const { jobs } = parse(read('.github/workflows/ci.yml')) as {
    jobs: { independent: { steps: { id?: string; run?: string }[] } };
  };
  const step = jobs.independent.steps.find(({ id }) => id === 'select');
  expect(step?.run).toBeTruthy();
  const run = (tasks: string, plan: string) => {
    const root = mkdtempSync(join(tmpdir(), 'duxt-ci-output-'));
    try {
      const output = join(root, 'output');
      const result = spawnSync(
        'bash',
        ['-e', '-o', 'pipefail', '-c', step!.run!],
        {
          env: {
            ...process.env,
            ASSIGNED: tasks,
            PLAN: plan,
            GITHUB_OUTPUT: output
          },
          encoding: 'utf8'
        }
      );
      return {
        ...result,
        output: result.status === 0 ? readFileSync(output, 'utf8') : ''
      };
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };

  const selected = run(
    'lint format check:security',
    '{"lint":false,"format":true,"check:security":true}'
  );
  expect(selected.status, selected.stderr).toBe(0);
  expect(selected.output).toBe('tasks=format check:security\n');
  const empty = run('check:consumer', '{"check:consumer":false}');
  expect(empty.status, empty.stderr).toBe(0);
  expect(empty.output).toBe('tasks=\n');
  const missing = run('lint format', '{"lint":false}');
  expect(missing.status).toBeGreaterThan(0);
  expect(missing.stderr).toContain('Missing or invalid flag for format');
});

it('reuses the same run’s build when only the failed jobs are rerun', () => {
  interface Step {
    uses?: string;
    id?: string;
    name?: string;
    wait?: string;
    background?: boolean;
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
    'ci-site-${{ matrix.app }}',
    'ci-site-data'
  ]);
  expect(download?.background).toBe(true);
  const steps = jobs.site.steps;
  const checkout = steps.findIndex((step) =>
    step.uses?.startsWith('actions/checkout@')
  );
  const wait = steps.findIndex((step) => step.wait === download?.id);
  expect(steps.indexOf(download!)).toBeLessThan(checkout);
  expect(wait).toBeGreaterThan(checkout);
  expect(wait).toBeLessThan(
    steps.findIndex((step) => step.name === 'Unpack the build')
  );
  expect(download?.with?.pattern).toBe(
    "${{ matrix.content-data && 'ci-site-{www,data,pack}' || 'ci-site-{www,demo}' }}"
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
    jobs: { site: { needs?: string[]; steps: { run?: string }[] } };
  };

  expect(jobs.site.needs).toEqual(['plan', 'build']);
  for (const step of jobs.site.steps) {
    expect(step.run ?? '').not.toMatch(/\bgh\s+api\b/);
  }
});
