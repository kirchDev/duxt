import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  applies,
  evaluate,
  render,
  runJobs,
  type Context,
  type Job,
  type Step
} from './workflow-run';

const read = (path: string) =>
  readFileSync(
    fileURLToPath(new URL(`../../../${path}`, import.meta.url)),
    'utf8'
  );

interface Ci {
  'run-name': string;
  on: Record<string, { types?: string[]; branches?: string[] }>;
  concurrency: { group: string; 'cancel-in-progress': boolean };
  env: Record<string, string>;
  jobs: Record<string, Job>;
}
const ci = () => parse(read('.github/workflows/ci.yml')) as Ci;
const named = (job: Job, name: string) => {
  const step = job.steps.find((step) => step.name === name);
  if (!step) throw new Error(`ci.yml has no step "${name}"`);
  return step;
};
const used = (job: Job, action: string) =>
  job.steps.filter((step) => step.uses?.startsWith(`actions/${action}@`));

const sha = (digit: string) => digit.repeat(40);
const plan = JSON.stringify({
  'build:app': true,
  'check:skill': true,
  'check:extensions': true
});
const planned = {
  plan: { selected: plan, pack: 'true', 'draft-run': '', starters: '[]' }
};

function pull(
  options: {
    base?: string;
    trunk?: string;
    draft?: boolean;
    action?: string;
  } = {}
): Context {
  const { base = 'dev', trunk, draft = false } = options;
  return {
    vars: {},
    github: {
      event_name: 'pull_request',
      base_ref: base,
      ref: 'refs/pull/7/merge',
      sha: sha('d'),
      run_id: 100,
      event: {
        action: options.action ?? 'synchronize',
        pull_request: {
          number: 7,
          title: 'A change',
          draft,
          base: { ref: base, sha: sha('a') },
          head: { sha: sha('b') },
          ...(trunk && { stack: { base: { ref: trunk } } })
        }
      }
    }
  };
}

const push: Context = {
  vars: {},
  github: {
    event_name: 'push',
    base_ref: '',
    ref: 'refs/heads/dev',
    sha: sha('e'),
    run_id: 101,
    event: { head_commit: { message: 'feat: landed' } }
  }
};

const queued = 'refs/heads/gh-readonly-queue/dev/pr-7-0000000';
function group(run = 200, head = sha('c')): Context {
  return {
    vars: {},
    github: {
      event_name: 'merge_group',
      base_ref: '',
      ref: queued,
      sha: head,
      run_id: run,
      event: {
        action: 'checks_requested',
        merge_group: {
          base_ref: 'refs/heads/dev',
          base_sha: sha('a'),
          head_ref: queued,
          head_sha: head
        }
      }
    }
  };
}

const ran = (jobs: Ci['jobs'], context: Context, draftRun = '') =>
  Object.entries(
    runJobs(jobs, context, {
      plan: { ...planned.plan, 'draft-run': draftRun }
    })
  )
    .filter(([, { result }]) => result !== 'skipped')
    .map(([name]) => name);

/** The steps that run when each of them succeeds. */
function stepsRun(job: Job, context: Context) {
  const steps: Record<string, { conclusion: string }> = {};
  return job.steps
    .filter((step) => {
      const run = applies(step.if, { ...context, steps });
      if (step.id) steps[step.id] = { conclusion: run ? 'success' : 'skipped' };
      return run;
    })
    .map((step) => step.name ?? step.uses);
}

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
    ...jobs.site.strategy.matrix.include,
    ...jobs['content-site'].strategy.matrix.include,
    ...jobs['demo-site'].strategy.matrix.include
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
      'split',
      'split_slash',
      'split_prefix',
      'prefix_except_default',
      'prefix_and_default',
      'unconfigured',
      'tolerated',
      'compare'
    ].map((part) => ['check:static-export', part]),
    ...['first', 'second'].map((part) => ['check:deploy-determinism', part]),
    ...['large', 'original', 'english', 'german', 'unprefixed', 'export'].map(
      (part) => ['check:locales', part]
    ),
    ...['wide-phone', 'wide-desktop', 'centred-phone', 'centred-desktop'].map(
      (part) => ['check:overflow', part]
    ),
    ...[
      'navigation',
      'wiki',
      'documentation',
      'structure',
      'components',
      'landing',
      'consent',
      'create'
    ].map((part) => ['check:interactive', part]),
    ...['unchanged', 'renamed'].map((part) => ['check:wiki', part]),
    ...['sidebar', 'focus', 'header', 'menu'].map((part) => [
      'check:interactive',
      part
    ])
  ]);
});

it('uses the same Node release for outputs whose build ID includes process.version', () => {
  const { jobs } = parse(read('.github/workflows/ci.yml'));
  for (const job of [
    jobs.plan,
    jobs.independent,
    jobs.build,
    jobs.pack,
    jobs.prepare,
    jobs.site,
    jobs['content-site']
  ]) {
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
  const key = (context: Context) => render(concurrency.group, context).trim();
  expect(key(pull())).toBe('ci-7');
  expect(key(pull({ draft: true }))).toBe(`ci-7-draft-${sha('d')}`);
  expect(
    key({ ...pull({ draft: true }), vars: { DUXT_REUSE_DRAFT_CI: 'false' } })
  ).toBe('ci-7');
  expect(key(pull({ base: 'main', draft: true }))).toBe('ci-7');
  expect(key(push)).toBe('ci-refs/heads/dev');
  expect(concurrency['cancel-in-progress']).toBe(true);

  const cancelName = 'supersede-draft';
  const cancel = jobs[cancelName];
  expect(cancel.needs).toBe('plan');
  expect(cancel.if).toContain("needs.plan.outputs.draft-run == ''");
  expect(cancel.if).toContain('!github.event.pull_request.draft');
  expect(cancel.concurrency).toEqual({
    group: 'ci-${{ github.event.pull_request.number }}-draft-${{ github.sha }}',
    'cancel-in-progress': true
  });
  // The gate alone waits for the cancellation.
  for (const [name, job] of Object.entries(jobs) as [string, Job][])
    if (name !== 'gate')
      expect([job.needs].flat(), name).not.toContain(cancelName);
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
    jobs: { gate: Job & { needs: string[] } };
  };
  const { needs } = jobs.gate;
  const { run } = named(jobs.gate, 'Require successful verification');
  expect([...needs, 'gate'].toSorted()).toEqual(Object.keys(jobs).toSorted());

  const root = mkdtempSync(join(tmpdir(), 'duxt-ci-gate-'));
  try {
    const summary = join(root, 'summary');
    const gate = (env: Record<string, string>) =>
      spawnSync('bash', ['-e', '-o', 'pipefail', '-c', run!], {
        env: {
          ...process.env,
          GITHUB_SERVER_URL: 'https://github.com',
          GITHUB_REPOSITORY: 'kirchDev/duxt',
          GITHUB_STEP_SUMMARY: summary,
          PLAN_RESULT: 'success',
          SECURITY_RESULT: 'success',
          FRESH_RESULTS: Array(7).fill('success').join(' '),
          DRAFT_RUN: '',
          ...env
        },
        encoding: 'utf8'
      });
    expect(gate({}).status).toBe(0);
    expect(
      gate({
        FRESH_RESULTS: [...Array(6).fill('success'), 'skipped'].join(' ')
      }).status
    ).toBe(1);
    const reuse = {
      DRAFT_RUN: '123',
      FRESH_RESULTS: Array(7).fill('skipped').join(' ')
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

const siteArchives = (job: Job, matrix: Context, prepared = false) => {
  const { env } = job as Job & { env: Record<string, string> };
  return render(env[prepared ? 'EARLY_ARCHIVES' : 'SITE_ARCHIVES'], { matrix });
};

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
      'content-site': { strategy: { matrix: { include: Context[] } } };
      site: {
        steps: Step[];
        strategy: {
          matrix: {
            include: {
              tasks?: string;
              'part-of'?: string;
              archives?: string;
            }[];
          };
        };
      };
    };
  };
  const uploads = jobs.build.steps.filter((step) =>
    step.uses?.startsWith('actions/upload-artifact@')
  );
  const download = jobs.site.steps.find((step) => step.id === 'site-files');
  expect(download?.uses).toMatch(/^actions\/download-artifact@/);

  expect(uploads.map((step) => step.with?.name)).toEqual([
    'ci-site-${{ matrix.app }}',
    'ci-site-${{ env.EXTRA_ARCHIVE }}'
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
  const { site, 'content-site': content, 'demo-site': demo } = ci().jobs;
  const pattern = (job: Job, matrix: Context) =>
    render(download!.with!.pattern!, {
      matrix,
      env: { SITE_ARCHIVES: siteArchives(job, matrix) }
    });
  expect(pattern(demo!, {})).toBe('ci-site-demo');
  for (const matrix of [
    ...jobs.site.strategy.matrix.include,
    ...jobs['content-site'].strategy.matrix.include
  ]) {
    const task = matrix.tasks ?? matrix['part-of'];
    const expected =
      task === 'check:extensions'
        ? 'www,data,pack'
        : task === 'check:wikilinks'
          ? 'www,data,bundle'
          : ['check:wiki', 'check:infobox'].includes(String(task ?? ''))
            ? 'www,data,pack,bundle'
            : 'www,demo';
    expect(
      pattern(matrix.archives ? content! : site!, matrix),
      String(task)
    ).toBe(`ci-site-{${expected}}`);
  }
  expect(download?.with?.['merge-multiple']).toBe(true);
  expect(download?.with?.['run-id']).toBeUndefined();
  for (const step of uploads) expect(step.with?.overwrite).toBe(true);

  const packTasks = jobs['content-site'].strategy.matrix.include
    .filter((job) => job.archives)
    .map((job) => job.tasks ?? job['part-of']);
  expect(packTasks.toSorted()).toEqual([
    'check:extensions',
    'check:infobox',
    'check:wiki',
    'check:wiki',
    'check:wikilinks'
  ]);
});

it('starts only the all-editions warm packs on the verified public source paths', () => {
  const { jobs } = parse(read('.github/workflows/ci.yml'));
  const pack = named(jobs.pack, 'Pack the content');
  const publicPaths = (releases: string, cacheable: string, verified: string) =>
    render(pack.env!.PUBLIC_PATHS, {
      env: { DUXT_DOCS_RELEASES: releases },
      steps: {
        'remote-sources': {
          outputs: { cacheable, verified, paths: 'one\ntwo' }
        }
      }
    });
  expect(publicPaths('all', 'true', 'true')).toBe('one\ntwo');
  for (const [cacheable, verified] of [
    ['false', 'true'],
    ['true', 'false'],
    ['true', '']
  ] as const)
    expect(publicPaths('all', cacheable, verified)).toBe('');
  expect(publicPaths('few', 'true', 'true')).toBe('');

  const context = pull({ base: 'main' });
  const site = jobs['content-site'];
  const fixtures = jobs.prepare.strategy.matrix.include;
  expect(fixtures).toEqual(
    site.strategy.matrix.include.filter((row: Context) => row.fixture)
  );
  expect(fixtures.map((row: Context) => row.fixture)).toEqual([
    'extensions',
    'wiki-unchanged',
    'wiki-renamed',
    'wikilinks'
  ]);
  const early = (matrix: Context) =>
    render(site.env.EARLY, {
      matrix,
      needs: { pack: { outputs: { prepare: 'true' } } }
    });
  // Only a local --expect invocation between the Infobox image hashes
  // can catch the CLI writing to the image instead of its --publish path.
  const infobox = site.strategy.matrix.include.find(
    (row: Context) => row.tasks === 'check:infobox'
  );
  expect(early(infobox)).toBe('false');
  expect(siteArchives(site, infobox)).toBe('{www,data,pack,bundle}');
  const planFor = (task: string) => {
    const selected = Object.fromEntries(
      [
        'check:wiki',
        'check:wikilinks',
        'check:infobox',
        'check:extensions'
      ].map((name) => [name, name === task])
    );
    return render(jobs.plan.outputs.pack, {
      steps: { plan: { outputs: { selected: JSON.stringify(selected) } } }
    });
  };
  expect(planFor('check:images')).toBe('false');
  expect(planFor('check:infobox')).toBe('true');
  for (const matrix of fixtures) {
    expect(early(matrix)).toBe('true');
    expect(planFor(matrix.tasks ?? matrix['part-of'])).toBe('true');
    const prep = render(jobs.prepare.env.SITE_ARCHIVES, { matrix });
    expect(prep).toBe(
      matrix.fixture === 'wiki-unchanged' ? '{pack,bundle}' : 'pack'
    );
    const site = siteArchives(jobs['content-site'], matrix, true);
    const files = ['www'];
    if (matrix.fixture === 'wikilinks') files.push('data');
    if (matrix.fixture !== 'extensions') files.push('bundle');
    expect(site).toBe(files.length === 1 ? 'www' : `{${files.join(',')}}`);
    const env = { FIXTURE: matrix.fixture, PACK_ATTEMPT: '2' };
    const published = render(
      used(jobs.prepare, 'upload-artifact')[0]!.with!.name!,
      { matrix, env }
    );
    expect(published).toBe(`ci-site-early-${matrix.fixture}-2`);
    for (const title of [
      'Look for the prepared pack',
      'Look once more after installation'
    ])
      expect(
        render(named(jobs['content-site'], title).with!.pattern!, { env })
      ).toBe(published);
  }

  const outputs = { ...planned, pack: { prepare: 'true' } };
  const full = runJobs(jobs, context, outputs);
  expect(full.prepare!.result).toBe('success');
  expect(full['content-site']!.result).toBe('success');
  for (const result of ['failure', 'skipped', 'cancelled']) {
    const failed = runJobs(jobs, context, outputs, { prepare: result });
    // A slow or broken preparation cannot block the original checks.
    expect(failed['content-site']!.result).toBe('success');
    expect(failed.site!.result).toBe('success');
  }
  for (const pack of ['true', 'false']) {
    const declined = runJobs(jobs, context, {
      plan: { ...planned.plan, pack }
    });
    expect(declined.pack!.result).toBe(pack === 'true' ? 'success' : 'skipped');
    expect(declined.prepare!.result).toBe('skipped');
    expect(declined['content-site']!.result).toBe('success');
  }
});

it('waits for a successful build through Actions without polling the jobs API', () => {
  const { jobs } = parse(read('.github/workflows/ci.yml')) as {
    jobs: Record<
      'site' | 'content-site' | 'prepare' | 'demo-site',
      { needs?: string[]; steps: { run?: string }[] }
    >;
  };

  expect(jobs.site.needs).toEqual(['plan', 'build', 'demo']);
  expect(jobs['demo-site'].needs).toEqual(['plan', 'demo']);
  expect(jobs['content-site'].needs).toEqual(['plan', 'build', 'pack']);
  expect(jobs.prepare.needs).toEqual(['plan', 'pack']);
  for (const step of [
    ...jobs.site.steps,
    ...jobs.prepare.steps,
    ...jobs['content-site'].steps
  ]) {
    expect(step.run ?? '').not.toMatch(/\bgh\s+api\b/);
  }
});

it('keeps the original inputs if a warm pack arrives during setup or later', () => {
  const job = ci().jobs['content-site']!;
  const select = named(
    job,
    'Select the original inputs while the pack is still running'
  );
  const retry = named(job, 'Look once more after installation');
  const rows = named(job, 'Fetch the rows for a local pack');
  const unpack = named(job, 'Unpack content data');
  const unpacks = (env: Context) =>
    evaluate(
      unpack.if!,
      { env },
      {
        contains: (list, key) => String(list).includes(String(key))
      }
    );
  const root = mkdtempSync(join(tmpdir(), 'duxt-pack-arrival-'));
  try {
    const file = join(root, 'env');
    const env = {
      FIXTURE: 'extensions',
      EARLY: 'true',
      EARLY_ARCHIVES: 'www',
      ORIGINAL_ARCHIVES: '{www,data,pack}',
      RUN_CHECK: 'true',
      RUNNER_TEMP: root,
      GITHUB_ENV: file
    };
    const decision = () => {
      writeFileSync(file, '');
      expect(bash(select.run!, root, env).status).toBe(0);
      return readFileSync(file, 'utf8');
    };
    expect(decision()).toBe('TRY_AGAIN=true\n');
    const pending = { ...env, TRY_AGAIN: 'true', CI_PREPARED_PACK: '' };
    expect(applies(retry.if, { env: pending })).toBe(true);
    expect(applies(rows.if, { env: pending })).toBe(false);
    expect(unpacks(pending)).toBe(true);
    expect(unpacks({ ...pending, ORIGINAL_ARCHIVES: 'www' })).toBe(false);
    const arrived = { ...pending, CI_PREPARED_PACK: '/prepared' };
    expect(unpacks(arrived)).toBe(false);
    expect(unpacks({ ...arrived, FIXTURE: 'wikilinks' })).toBe(true);

    // A partial handoff still has to pass the provenance check.
    mkdirSync(join(root, 'site'));
    writeFileSync(join(root, 'site/early-extensions.json'), '{}');
    expect(decision()).toBe('SITE_ARCHIVES=www\n');
    expect(applies(retry.if, { env })).toBe(false);
    // An incompatible early bundle needs the original rows after all.
    expect(applies(rows.if, { env: { ...env, CI_PREPARED_PACK: '' } })).toBe(
      true
    );
    expect(applies(select.if, { env: { ...env, EARLY: 'false' } })).toBe(false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

const freshJobs = [
  'plan',
  'security',
  'independent',
  'build',
  'pack',
  'demo',
  'site',
  'content-site',
  'demo-site',
  'starter',
  'gate'
];

it('reacts to requested merge group checks for dev only in CI and CodeQL', () => {
  const directory = new URL('../../../.github/workflows/', import.meta.url);
  const triggers = Object.fromEntries(
    readdirSync(directory)
      .filter((file) => file.endsWith('.yml'))
      .map((file) => [file, parse(read(`.github/workflows/${file}`)).on])
  );
  const reacting = Object.keys(triggers).filter(
    (file) => 'merge_group' in triggers[file]
  );
  expect(reacting.toSorted()).toEqual(['ci.yml', 'codeql.yml']);
  for (const file of reacting) {
    expect(triggers[file].merge_group).toEqual({
      types: ['checks_requested'],
      branches: ['dev']
    });
  }
  // The queue pushes `gh-readonly-queue/*`, which no push trigger may match.
  for (const [file, on] of Object.entries(triggers)) {
    if (!on.push) continue;
    expect(on.push.branches, file).toBeInstanceOf(Array);
    for (const branch of on.push.branches)
      expect(['main', 'dev', 'stage'], file).toContain(branch);
  }
});

it('keeps the pinned CodeQL body and its permissions for merge groups', () => {
  const { jobs } = parse(read('.github/workflows/codeql.yml'));
  expect(Object.keys(jobs)).toEqual(['codeql']);
  expect(jobs.codeql).toEqual({
    name: 'CodeQL',
    permissions: {
      'security-events': 'write',
      packages: 'read',
      actions: 'read',
      contents: 'read'
    },
    uses: 'kirchDev/workflows/.github/workflows/_codeql.yml@b163f8880766baad486dffdc3dd79f7f2f5b29e7'
  });
});

// No trigger starts one. It stands for any event the conditions do not name.
const manual: Context = {
  vars: {},
  github: { event_name: 'workflow_dispatch', ref: 'refs/heads/dev', event: {} }
};

const events = [
  ['merge group', group(), freshJobs, true],
  ['ready dev PR', pull(), ['supersede-draft', ...freshJobs], true],
  ['dev draft', pull({ draft: true }), freshJobs, true],
  ['ready PR into main', pull({ base: 'main' }), freshJobs, true],
  ['draft into main', pull({ base: 'main', draft: true }), ['gate'], false],
  ['dev push', push, ['build', 'gate'], false],
  ['manual run', manual, ['gate'], false],
  [
    'inner layer of a dev stack',
    pull({ base: 'layer-1', trunk: 'dev' }),
    ['supersede-draft', ...freshJobs],
    true
  ],
  [
    'inner draft layer of a dev stack',
    pull({ base: 'layer-1', trunk: 'dev', draft: true }),
    freshJobs,
    true
  ],
  [
    'inner layer of a main stack',
    pull({ base: 'layer-1', trunk: 'main' }),
    freshJobs,
    true
  ],
  [
    'inner draft layer of a main stack',
    pull({ base: 'layer-1', trunk: 'main', draft: true }),
    ['gate'],
    false
  ]
] as [string, Context, string[], boolean][];

it.each(events)(
  'runs the expected jobs for a %s',
  (_name, context, expected) => {
    expect(ran(ci().jobs, context).toSorted()).toEqual(expected.toSorted());
  }
);

it.each(events)(
  'reports the required check for a %s only if the run verifies it',
  (_name, context, _jobs, verifies) => {
    const { jobs } = ci();
    const needs = runJobs(jobs, context, planned);
    const name = render(jobs.gate!.name, { ...context, needs });
    expect(name).toBe(verifies ? 'CI / Gate' : 'CI / Gate (not verified)');
  }
);

it.each(events)(
  'verifies a %s at the gate exactly where it reports the required check',
  (_name, context) => {
    const { jobs } = ci();
    const needs = runJobs(jobs, context, planned);
    expect(needs.gate!.result).toBe('success');
    const required =
      render(jobs.gate!.name, { ...context, needs }) === 'CI / Gate';
    expect(stepsRun(jobs.gate!, { ...context, needs })).toEqual([
      required
        ? 'Require successful verification'
        : 'Say that this run verified nothing'
    ]);
  }
);

// GitHub shows the source text for a job cancelled before it starts.
it('keeps the unevaluated gate name readable and apart from the required check', () => {
  const { name } = ci().jobs.gate!;
  expect(name).toMatch(/^CI \/ Gate/);
  expect(name).not.toBe('CI / Gate');
});

it('reads the draft run in place of fresh jobs only on the PR path', () => {
  const { jobs } = ci();
  expect(ran(jobs, pull({ action: 'ready_for_review' }), '123')).toEqual([
    'plan',
    'security',
    'gate'
  ]);
  const reuse = named(jobs.plan!, 'Look for completed draft verification');
  const ready = { action: 'ready_for_review' };
  expect(applies(reuse.if, pull(ready))).toBe(true);
  expect(
    applies(reuse.if, pull({ ...ready, base: 'layer-1', trunk: 'dev' }))
  ).toBe(true);
  expect(applies(reuse.if, pull({ ...ready, base: 'main' }))).toBe(false);
  expect(applies(reuse.if, group())).toBe(false);
});

it('gives each merge group its own concurrency key, also for a malformed event', () => {
  const { concurrency } = ci();
  const key = (context: Context) => render(concurrency.group, context).trim();
  const malformed: Context = {
    vars: {},
    github: { event_name: 'merge_group', ref: queued, run_id: 202, event: {} }
  };
  const keys = [
    group(200),
    group(201, sha('f')),
    malformed,
    pull(),
    pull({ draft: true }),
    push
  ].map(key);
  expect(new Set(keys).size).toBe(keys.length);
  expect(key(group(200))).toBe('ci-merge-group-200');
});

it('selects the released editions from the branch a run lands on', () => {
  const { env } = ci();
  const releases = (context: Context) =>
    render(env.DUXT_DOCS_RELEASES, context);
  expect(releases(group())).toBe('few');
  expect(releases(pull())).toBe('few');
  expect(releases(push)).toBe('few');
  expect(releases(pull({ base: 'layer-1', trunk: 'dev' }))).toBe('few');
  expect(releases(pull({ base: 'layer-1', trunk: 'main' }))).toBe('all');
  expect(releases(pull({ base: 'main' }))).toBe('all');
  const { independent, build } = ci().jobs;
  for (const step of [
    named(independent!, "Resolve the Workers check's remote-source cache key"),
    named(build!, 'Resolve the remote-source cache key')
  ])
    expect(step.env?.DUXT_DOCS_RELEASES).toBe('all');
});

it('plans the event revisions against the branch policy that applies', () => {
  const { plan: job } = ci().jobs;
  const { env } = named(job!, 'Plan checks for the event revisions');
  const inputs = (context: Context) =>
    ['TARGET', 'BASE_SHA', 'HEAD_SHA'].map((name) => {
      expect(env, name).toHaveProperty(name);
      return render(env![name], context);
    });
  expect(inputs(group())).toEqual(['dev', sha('a'), sha('c')]);
  expect(inputs(pull())).toEqual(['dev', sha('a'), sha('b')]);
  expect(inputs(pull({ base: 'main' }))).toEqual(['main', sha('a'), sha('b')]);
  // The immediate base stays the diff base of an inner layer.
  expect(inputs(pull({ base: 'layer-1', trunk: 'dev' }))).toEqual([
    'dev',
    sha('a'),
    sha('b')
  ]);
});

it('checks out the merge group head in every job', () => {
  const { jobs } = ci();
  const skill = { select: { outputs: { tasks: 'check:skill' } } };
  const checkouts: string[] = [];
  for (const [name, job] of Object.entries(jobs)) {
    for (const step of used(job, 'checkout')) {
      checkouts.push(name);
      // Without a ref the action checks out `github.sha`.
      expect(['', sha('c')]).toContain(
        render(step.with?.ref, { ...group(), steps: skill })
      );
    }
  }
  expect(checkouts).toEqual([
    'plan',
    'security',
    'independent',
    'build',
    'pack',
    'demo',
    'site',
    'prepare',
    'content-site',
    'demo-site',
    'starter'
  ]);
  const [checkout] = used(jobs.independent!, 'checkout');
  expect(render(checkout!.with?.ref, { ...pull(), steps: skill })).toBe(
    sha('b')
  );
});

it('keys the content caches of a merge group by its head', () => {
  const { independent, build } = ci().jobs;
  const keys = (context: Context) =>
    [...independent!.steps, ...build!.steps]
      // `cache/restore` writes nothing.
      .filter((step) => /^actions\/cache(?:\/save)?@/.test(step.uses ?? ''))
      .map((step) =>
        render(step.with?.key, {
          ...context,
          steps: {
            'worker-parse': { outputs: { fingerprint: 'rows' } },
            'worker-sources': { outputs: { key: 'sources' } },
            'content-parse': { outputs: { fingerprint: 'rows' } }
          }
        })
      );
  const suffix = `-${sha('c')}`;
  expect(keys(group())).toEqual([
    `ci-workers-v2-rows${suffix}`,
    `sources${suffix}`,
    `ci-content-parse-v1-rows${suffix}`
  ]);
  expect(keys(pull())).toEqual([
    'ci-workers-v2-rows',
    'sources',
    `ci-content-parse-v1-rows-${sha('d')}`
  ]);
  expect(keys(push)).toEqual([
    'ci-workers-v2-rows',
    'sources',
    'ci-content-parse-v1-rows'
  ]);
});

it('builds, packs and uploads the site for a merge group as for a PR', () => {
  const { build } = ci().jobs;
  const steps = [
    named(build!, 'Build the site'),
    named(build!, 'Pack the build'),
    named(build!, 'Record what this build verified'),
    ...used(build!, 'upload-artifact')
  ];
  expect(steps).toHaveLength(5);
  const state = (context: Context) => ({
    ...context,
    matrix: { app: 'www' },
    env: { RUN_BUILD: 'true', EXTRA_ARCHIVE: 'data' },
    steps: {
      'content-parse': { outputs: { fingerprint: 'rows' } },
      'content-cache': { outputs: { 'cache-hit': 'true' } }
    }
  });
  for (const step of steps) {
    expect(applies(step.if, state(group())), step.name).toBe(true);
    expect(applies(step.if, state(pull())), step.name).toBe(true);
    // A dev push only warms the parse cache.
    expect(applies(step.if, state(push)), step.name).toBe(false);
  }
});

it('uploads each data archive alongside the job that produced it', () => {
  const { build } = ci().jobs;
  const { env } = build as Job & { env: Record<string, string> };
  for (const [app, names] of [
    ['www', ['www', 'data']],
    ['pack', ['pack', 'bundle']],
    ['demo', ['demo']]
  ] as const) {
    const matrix = { app };
    const context = {
      ...pull(),
      matrix,
      runner: { temp: '/temp' },
      env: {
        RUN_BUILD: 'true',
        EXTRA_ARCHIVE: render(env.EXTRA_ARCHIVE!, { matrix })
      }
    };
    const uploads = used(build!, 'upload-artifact').filter((step) =>
      applies(step.if, context)
    );
    expect(uploads.map((step) => render(step.with!.name!, context))).toEqual(
      names.map((name) => `ci-site-${name}`)
    );
    for (const [index, name] of names.entries()) {
      expect(
        render(uploads[index]!.with!.path!, context).trim().split('\n')
      ).toEqual([`/temp/${name}.tar.zst`, `/temp/${name}.json`]);
    }
  }
});

it('hands each packing check just the archives it reads', () => {
  const { build, 'content-site': site } = ci().jobs;
  const root = mkdtempSync(join(tmpdir(), 'duxt-ci-pack-'));
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const run = (
    step: Step,
    matrix: Context,
    cwd: string,
    env: Record<string, string> = {}
  ) => {
    const result = bash(
      render(step.run, { ...pull({ base: 'main' }), matrix }),
      join(root, cwd),
      {
        PATH: `${join(root, 'bin')}:${process.env.PATH}`,
        RUNNER_TEMP: join(root, 'temp'),
        GITHUB_ENV: join(root, 'env'),
        SITE_ARCHIVES: siteArchives(site!, matrix),
        GITHUB_OUTPUT: join(root, 'outputs'),
        ...env
      }
    );
    expect(result.status, result.stdout + result.stderr).toBe(0);
  };
  try {
    const rows = 'apps/www/.data/content/contents.sqlite';
    // The packer: it parses on its own, and knows nothing of the site's build.
    write(
      'bin/node',
      `#!/bin/sh
for directory; do :; done
mkdir -p "$directory/id" .data/content
echo bundle > "$directory/id/page"
echo id > "$directory/current"
echo 'rows of the packer' > .data/content/contents.sqlite
`
    );
    chmodSync(join(root, 'bin/node'), 0o755);
    mkdirSync(join(root, 'temp/site'), { recursive: true });
    mkdirSync(join(root, 'apps/www'), { recursive: true });
    const pack = named(build!, 'Pack the content');
    write('apps/www/.data/content/source/page.md', 'from pack');
    write('apps/www/.data/content/unrelated/other.md', 'other');
    run(pack, { app: 'pack' }, 'apps/www');
    const members = () => {
      const result = spawnSync(
        'tar',
        ['--zstd', '-tf', join(root, 'temp/pack.tar.zst')],
        { encoding: 'utf8' }
      );
      expect(result.status).toBe(0);
      return result.stdout.trim().split('\n');
    };
    expect(members()).toEqual(['.data/content/contents.sqlite']);
    expect(existsSync(join(root, 'outputs'))).toBe(false);
    symlinkSync('unrelated', join(root, 'apps/www/.data/content/link'));
    for (const suffix of ['missing', 'link']) {
      run(pack, { app: 'pack' }, 'apps/www', {
        PUBLIC_PATHS: `apps/www/.data/content/source\napps/www/.data/content/${suffix}`
      });
      expect(members()).toEqual(['.data/content/contents.sqlite']);
      expect(existsSync(join(root, 'outputs'))).toBe(false);
    }
    run(pack, { app: 'pack' }, 'apps/www', {
      PUBLIC_PATHS: 'apps/www/.data/content/source'
    });
    expect(members()).toEqual([
      '.data/content/contents.sqlite',
      '.data/content/source/',
      '.data/content/source/page.md'
    ]);
    expect(readFileSync(join(root, 'outputs'), 'utf8')).toBe('prepare=true\n');
    // The archives the jobs pass on.
    rmSync(join(root, 'apps'), { recursive: true });
    rmSync(join(root, 'temp/bundle'), { recursive: true });
    write(rows, 'rows of the site');
    write('apps/www/.data/content/source/page.md', 'source');
    write('apps/www/.data/duxt/report-notes.json', 'notes');
    write('apps/www/.output/server.mjs', 'server');
    run(named(build!, 'Pack the build'), { app: 'www' }, '.');
    for (const archive of ['www', 'data', 'pack', 'bundle'])
      renameSync(
        join(root, `temp/${archive}.tar.zst`),
        join(root, `temp/site/${archive}.tar.zst`)
      );

    const { include } = (
      site as Job & { strategy: { matrix: { include: Context[] } } }
    ).strategy.matrix;
    const checks = include.filter((row) => row.archives);
    expect(checks.length).toBeGreaterThan(3);
    for (const matrix of checks) {
      for (const path of ['apps', 'env', 'temp/bundle'])
        rmSync(join(root, path), { recursive: true, force: true });
      mkdirSync(join(root, 'apps/www'), { recursive: true });
      run(named(site!, 'Unpack content data'), matrix, 'apps/www');
      const file = (path: string) => readFileSync(join(root, path), 'utf8');
      const name = String(matrix.name);
      if (matrix.tasks === 'check:extensions') {
        expect(existsSync(join(root, 'temp/bundle')), name).toBe(false);
        expect(existsSync(join(root, 'env')), name).toBe(false);
      } else {
        const bundle = /^CI_PACK_BUNDLE=(.+)$/m.exec(file('env'))?.[1];
        expect(bundle, name).toBe(join(root, 'temp/bundle'));
        expect(readFileSync(join(bundle!, 'current'), 'utf8')).toBe('id\n');
        expect(readFileSync(join(bundle!, 'id/page'), 'utf8')).toBe('bundle\n');
      }
      // Its report compares the rows with the notes of the site's build.
      expect(file(rows).trim(), name).toBe(
        matrix.tasks === 'check:wikilinks'
          ? 'rows of the site'
          : 'rows of the packer'
      );
      expect(file('apps/www/.data/content/source/page.md')).toBe('source');
      expect(file('apps/www/.data/duxt/report-notes.json')).toBe('notes');
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

const bash = (script: string, cwd: string, env: Record<string, string>) =>
  spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, ...env }
  });

function withRepository(
  use: (repository: {
    root: string;
    git: (...args: string[]) => string;
    commit: (path: string) => string;
  }) => void
) {
  const root = mkdtempSync(join(tmpdir(), 'duxt-ci-group-'));
  const git = (...args: string[]) => {
    const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(result.stderr);
    return result.stdout.trim();
  };
  try {
    git('init', '-q', '--initial-branch=dev');
    git('config', 'user.name', 'Merge group fixture');
    git('config', 'user.email', 'fixture@example.com');
    git('config', 'commit.gpgsign', 'false');
    use({
      root,
      git,
      commit(path) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), `${path}\n`);
        git('add', path);
        git('commit', '-qm', `Change ${path}`);
        return git('rev-parse', 'HEAD');
      }
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

it('plans only a consistent merge group for dev', () => {
  const step = named(ci().jobs.plan!, 'Require the exact merge group');
  expect(applies(step.if, group())).toBe(true);
  expect(applies(step.if, pull())).toBe(false);

  withRepository(({ root, git, commit }) => {
    const base = commit('base.md');
    const landed = commit('landed.md');
    const candidate = commit('a.md');
    const head = commit('b.md');
    // `dev` moved on while the group waited.
    git('switch', '-q', '--detach', landed);
    const advanced = commit('later.md');

    const event = {
      action: 'checks_requested',
      merge_group: {
        base_ref: 'refs/heads/dev',
        base_sha: landed,
        head_ref: queued,
        head_sha: head
      }
    };
    const path = join(root, '.git', 'event.json');
    const check = (
      payload: unknown,
      env: Record<string, string> = {},
      checkout = head,
      dev = advanced
    ) => {
      git('update-ref', 'refs/remotes/origin/dev', dev);
      git('switch', '-q', '--detach', checkout);
      writeFileSync(path, JSON.stringify(payload));
      return bash(step.run!, root, {
        GITHUB_EVENT_PATH: path,
        GITHUB_SHA: head,
        GITHUB_REF: queued,
        ...env
      });
    };
    const change = (fields: Record<string, unknown>) => ({
      ...event,
      merge_group: { ...event.merge_group, ...fields }
    });

    const valid = check(event);
    expect(valid.status, valid.stderr + valid.stdout).toBe(0);
    expect(check(change({ base_sha: base })).status).toBe(0);

    // An input that names one check has to pass all the others.
    const rejected: Record<string, ReturnType<typeof check>> = {
      'empty event': check({}),
      'other action': check({ ...event, action: 'destroyed' }),
      'other target': check(change({ base_ref: 'refs/heads/main' })),
      'missing base': check(change({ base_sha: undefined })),
      'abbreviated base': check(change({ base_sha: landed.slice(0, 12) })),
      'missing head': check(change({ head_sha: undefined })),
      'mismatched head': check(change({ head_sha: candidate })),
      'mismatched ref': check(change({ head_ref: 'refs/heads/other' })),
      'mismatched run': check(event, { GITHUB_SHA: candidate }, candidate),
      'other checkout': check(event, {}, candidate),
      // What a prefix group would send if its base were the group before it.
      'base outside dev': check(change({ base_sha: candidate })),
      'base outside the head': check(change({ base_sha: advanced })),
      'unknown base': check(change({ base_sha: sha('9') })),
      'base equal to the head': check(
        change({ base_sha: head }),
        {},
        head,
        head
      )
    };
    for (const [name, { status, stdout }] of Object.entries(rejected)) {
      expect(status, name).toBe(1);
      expect(stdout, name).toContain('::error::');
    }
  });
});

it('selects the union of its members’ checks for a merge group', () => {
  const planner = fileURLToPath(
    new URL('../../../scripts/ci-plan.ts', import.meta.url)
  );
  withRepository(({ root, git, commit }) => {
    const selected = (from: string, to: string) => {
      const { stdout, stderr, status } = spawnSync(
        process.execPath,
        [planner, 'dev', from, to],
        { cwd: root, encoding: 'utf8' }
      );
      expect(status, stderr).toBe(0);
      const plan = JSON.parse(stdout) as Record<string, boolean>;
      return Object.keys(plan).filter((task) => plan[task]);
    };
    const base = commit('base.md');
    const seo = commit('apps/www/scripts/check-seo.ts');
    git('switch', '-qc', 'other', base);
    const consumer = commit('packages/duxt/scripts/consumer-prerender.ts');
    git('switch', '-qc', 'group', seo);
    git('merge', '-qm', 'Combine both', consumer);

    const [a, b] = [selected(base, seo), selected(base, consumer)];
    expect(a).toContain('check:seo');
    expect(a).not.toContain('check:consumer');
    expect(b).toContain('check:consumer');
    expect(b).not.toContain('check:seo');
    expect(selected(base, git('rev-parse', 'HEAD')).toSorted()).toEqual(
      [...new Set([...a, ...b])].toSorted()
    );
  });
});

it('fails the release guard for a workflow-only member a sibling would mask', () => {
  const guard = fileURLToPath(
    new URL(
      '../../../packages/duxt/scripts/check-deploy-release.ts',
      import.meta.url
    )
  );
  const { plan: job } = ci().jobs;
  expect(named(job!, 'Plan checks for the event revisions').run).toContain(
    'check-deploy-release.ts "$BASE_SHA" "$HEAD_SHA"'
  );
  withRepository(({ root, commit }) => {
    const check = (from: string, to: string) =>
      spawnSync(process.execPath, [guard, from, to], { cwd: root }).status;
    const base = commit('base.md');
    const member = commit('.github/workflows/duxt-build.yml');
    const sibling = commit('packages/duxt/app/sibling.ts');
    expect(check(base, member)).toBe(1);
    expect(check(base, sibling)).toBe(0);
  });
});

it('reads only site artifacts this run built for the same revision and plan', () => {
  const { build, site } = ci().jobs;
  const record = named(build!, 'Record what this build verified');
  const verify = named(site!, 'Require this run’s site artifacts');
  const order = site!.steps.map((step) => step.name);
  expect(order.indexOf(verify.name)).toBeLessThan(
    order.indexOf('Unpack the build')
  );
  for (const step of used(site!, 'download-artifact'))
    expect(step.with).not.toHaveProperty('run-id');

  withRepository(({ root, git, commit }) => {
    const base = commit('base.md');
    const member = commit('a.md');
    const head = commit('b.md');
    const temp = join(root, '.git', 'runner');
    const files = join(temp, 'site');

    const context = (revision: string, matrix: Context) => {
      const event = group(200, revision);
      const { merge_group } = (
        event.github as { event: { merge_group: Record<string, string> } }
      ).event;
      merge_group.base_sha = base;
      return {
        ...event,
        matrix,
        needs: { plan: { outputs: { fingerprint: `plan-${revision}` } } }
      };
    };
    const variables = (
      step: Step,
      revision: string,
      matrix: Context,
      env: Record<string, string>
    ) => ({
      RUNNER_TEMP: temp,
      GITHUB_RUN_ID: '200',
      GITHUB_RUN_ATTEMPT: '1',
      GITHUB_SHA: revision,
      DUXT_DOCS_RELEASES: 'few',
      ...Object.fromEntries(
        Object.entries(step.env ?? {}).map(([name, value]) => [
          name,
          render(value, context(revision, matrix))
        ])
      ),
      ...env
    });
    const produce = (
      app: string,
      revision = head,
      env: Record<string, string> = {}
    ) => {
      git('switch', '-q', '--detach', revision);
      const matrix = { app };
      const result = bash(
        render(record.run, context(revision, matrix)),
        root,
        variables(record, revision, matrix, env)
      );
      expect(result.status, result.stderr).toBe(0);
      for (const artifact of app === 'www'
        ? ['www', 'data']
        : app === 'pack'
          ? ['pack', 'bundle']
          : [app]) {
        writeFileSync(join(files, `${artifact}.tar.zst`), artifact);
        cpSync(join(temp, `${artifact}.json`), join(files, `${artifact}.json`));
      }
    };
    const consume = (
      row: 'pack' | 'bundle' | 'both' | 'demo-only' | '',
      env: Record<string, string> = {}
    ) => {
      const job =
        row === 'demo-only'
          ? ci().jobs['demo-site']!
          : row
            ? ci().jobs['content-site']!
            : site!;
      const tasks = {
        pack: 'check:extensions',
        bundle: 'check:wikilinks',
        both: 'check:wiki',
        'demo-only': 'check:interactive',
        '': 'check:seo'
      };
      const matrix = (
        job as Job & { strategy: { matrix: { include: Context[] } } }
      ).strategy.matrix.include.find(
        (entry) => (entry.tasks ?? entry['part-of']) === tasks[row]
      )!;
      const SITE_ARCHIVES = siteArchives(job, matrix);
      const selected = {
        ...context(head, matrix),
        env: { RUN_CHECK: 'true', SITE_ARCHIVES }
      };
      expect(applies(verify.if, selected)).toBe(true);
      return bash(
        render(verify.run, context(head, matrix)),
        root,
        variables(verify, head, matrix, { SITE_ARCHIVES, ...env })
      );
    };
    const reset = () => {
      rmSync(temp, { recursive: true, force: true });
      mkdirSync(files, { recursive: true });
      for (const app of ['www', 'demo', 'pack']) produce(app);
    };

    reset();
    expect(consume('').status).toBe(0);
    expect(consume('both').status).toBe(0);
    // Each early pack records the attempt of the cold rows that fed it.
    const early = join(files, 'early-extensions');
    const check = () =>
      bash(
        render(verify.run, context(head, {})),
        root,
        variables(
          verify,
          head,
          {},
          {
            SITE_ARCHIVES: 'www',
            EARLY: 'true',
            FIXTURE: 'extensions',
            GITHUB_RUN_ATTEMPT: '3',
            PACK_ATTEMPT: '2'
          }
        )
      ).status;
    const metadata = JSON.parse(readFileSync(join(files, 'pack.json'), 'utf8'));
    const handoff = (patch: Record<string, string> = {}) =>
      writeFileSync(
        early + '.json',
        JSON.stringify({
          ...metadata,
          artifact: 'early-extensions',
          packAttempt: '2',
          attempt: '3',
          ...patch
        })
      );
    expect(check()).toBe(1);
    writeFileSync(early + '.tar.zst', 'prepared');
    expect(check()).toBe(1);
    handoff();
    expect(check()).toBe(0);
    for (const patch of [
      { packAttempt: '1' },
      { attempt: '1' },
      { attempt: '4' },
      { artifact: 'early-infobox' },
      { head: member },
      { plan: 'other' },
      { run: '201' }
    ]) {
      handoff(patch);
      expect(check()).toBe(1);
    }
    reset();
    // Rerunning only the failed site jobs keeps the build of the first attempt.
    expect(consume('both', { GITHUB_RUN_ATTEMPT: '2' }).status).toBe(0);
    // A rerun of Build (pack) need not rerun Build (www).
    produce('pack', head, { GITHUB_RUN_ATTEMPT: '2' });
    const retry = { GITHUB_RUN_ATTEMPT: '2' };
    expect(consume('both', retry).status).toBe(0);
    for (const name of ['data', 'bundle']) {
      reset();
      const recordFile = join(files, `${name}.json`);
      const old = JSON.parse(readFileSync(recordFile, 'utf8'));
      writeFileSync(recordFile, JSON.stringify({ ...old, attempt: '2' }));
      const split = consume('both', retry);
      expect(split.status, name).toBe(1);
      expect(split.stdout, name).toContain('different build attempts');
    }
    reset();
    rmSync(join(files, 'bundle.tar.zst'));
    expect(consume('pack').status).toBe(0);
    expect(consume('bundle').status).toBe(1);
    reset();
    rmSync(join(files, 'pack.tar.zst'));
    expect(consume('bundle').status).toBe(0);
    expect(consume('pack').status).toBe(1);
    reset();
    // The jobs of the demo start before duxt.app is built.
    for (const artifact of ['www', 'data', 'pack', 'bundle'])
      rmSync(join(files, `${artifact}.tar.zst`));
    expect(consume('demo-only').status).toBe(0);
    rmSync(join(files, 'demo.tar.zst'));
    expect(consume('demo-only').status).toBe(1);

    const rejects = (
      name: string,
      change: () => void,
      row: Parameters<typeof consume>[0] = ''
    ) => {
      reset();
      change();
      const { status, stdout } = consume(row);
      expect(status, name).toBe(1);
      expect(stdout, name).toContain('::error::');
    };
    rejects('missing archive', () => rmSync(join(files, 'demo.tar.zst')));
    rejects('missing record', () => rmSync(join(files, 'www.json')));
    rejects('missing pack', () => rmSync(join(files, 'pack.tar.zst')), 'both');
    rejects(
      'missing bundle',
      () => rmSync(join(files, 'bundle.tar.zst')),
      'both'
    );
    rejects('missing data', () => rmSync(join(files, 'data.json')), 'both');
    rejects('member alone', () =>
      produce('www', member, { PLAN: `plan-${head}` })
    );
    rejects('superseded group', () =>
      produce('www', head, { GITHUB_RUN_ID: '199' })
    );
    rejects('all releases', () =>
      produce('demo', head, { DUXT_DOCS_RELEASES: 'all' })
    );
    rejects('other plan', () => produce('www', head, { PLAN: 'other' }));
    rejects('other base', () => produce('www', head, { BASE_SHA: member }));
    rejects('later attempt', () =>
      produce('www', head, { GITHUB_RUN_ATTEMPT: '2' })
    );
    rejects('impossible attempt', () =>
      produce('www', head, { GITHUB_RUN_ATTEMPT: '0' })
    );
    rejects('another artifact', () =>
      cpSync(join(files, 'demo.json'), join(files, 'www.json'))
    );
  });
});

it('passes the merge group gate only on fresh success of every required job', () => {
  const { jobs } = ci();
  const step = named(jobs.gate!, 'Require successful verification');
  const root = mkdtempSync(join(tmpdir(), 'duxt-ci-group-gate-'));
  try {
    const verdict = (
      context: Context,
      results: Record<string, string> = {},
      draftRun = '',
      prepare = ''
    ) => {
      const needs = runJobs(
        jobs,
        context,
        { plan: { ...planned.plan, 'draft-run': draftRun }, pack: { prepare } },
        results
      );
      if (!applies(step.if, { ...context, needs })) return 'not verified';
      const env = Object.fromEntries(
        Object.entries(step.env!).map(([name, value]) => [
          name,
          render(value, { ...context, needs })
        ])
      );
      return bash(step.run!, root, {
        GITHUB_SERVER_URL: 'https://github.com',
        GITHUB_REPOSITORY: 'kirchDev/duxt',
        GITHUB_STEP_SUMMARY: join(root, 'summary'),
        ...env
      }).status;
    };
    expect(verdict(group())).toBe(0);
    const main = pull({ base: 'main' });
    expect(verdict(main, {}, '', 'true')).toBe(0);
    for (const prepare of ['failure', 'cancelled', 'skipped', ''])
      expect(verdict(main, { prepare }, '', 'true'), prepare).toBe(1);
    const required = freshJobs.filter((name) => name !== 'gate');
    for (const name of required) {
      for (const result of ['failure', 'cancelled', 'skipped', ''])
        expect(verdict(group(), { [name]: result }), `${name} ${result}`).toBe(
          1
        );
    }
    // Draft evidence belongs to a pull request, never to a group.
    expect(verdict(group(), {}, '123')).toBe(1);
    expect(verdict(pull(), {}, '123')).toBe(0);
    for (const name of ['plan', 'site'])
      expect(verdict(pull(), { [name]: 'skipped' }), name).toBe(1);
    expect(verdict(pull({ base: 'main', draft: true }))).toBe('not verified');
    expect(verdict(push)).toBe('not verified');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('records a check the plan leaves out in the job that ran for it', () => {
  const { independent, build, site } = ci().jobs;
  const select = independent!.steps.find(({ id }) => id === 'select')!;
  const root = mkdtempSync(join(tmpdir(), 'duxt-ci-unselected-'));
  try {
    const { status, stdout } = bash(select.run!, root, {
      ASSIGNED: 'lint format',
      PLAN: '{"lint":false,"format":true}',
      GITHUB_OUTPUT: join(root, 'output')
    });
    expect(status).toBe(0);
    expect(stdout).toBe('Not selected by the plan: lint\n');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  for (const [job, name] of [
    [build!, 'RUN_BUILD'],
    [site!, 'RUN_CHECK']
  ] as const) {
    const step = named(job, 'Record that the plan left this job out');
    expect(applies(step.if, { env: { [name]: 'false' } })).toBe(true);
    expect(applies(step.if, { env: { [name]: 'true' } })).toBe(false);
  }
});

it('names a run after its pull request, merge group or commit', () => {
  const name = (context: Context) => render(ci()['run-name'], context).trim();
  expect(name(group())).toBe(`CI | Merge group ${sha('c')}`);
  expect(name(pull())).toBe('CI | A change');
  expect(name(pull({ base: 'main' }))).toBe('A change');
  // `scripts/ci-draft.ts` finds the draft run by this title.
  for (const draft of [
    pull({ draft: true }),
    pull({ base: 'layer-1', trunk: 'dev', draft: true })
  ])
    expect(name(draft)).toBe(`Dev draft CI #7 at ${sha('d')}`);
  expect(name(push)).toBe('feat: landed');
});

it('evaluates workflow expressions as GitHub does', () => {
  const context = { github: { base_ref: 'Dev', event: {} } };
  expect(evaluate("github.base_ref == 'dev'", context)).toBe(true);
  expect(evaluate("github.event.a.b == ''", context)).toBe(true);
  expect(evaluate("github.event.a.b || 'x' && 'y'", context)).toBe('y');
  expect(evaluate("!(github.event.a == 'b')", context)).toBe(true);
  expect(evaluate("fromJSON('{\"a:b\":true}')['a:b'] != true", {})).toBe(false);
  expect(applies("github.base_ref == 'dev'", context, false)).toBe(false);
  expect(() => evaluate('gibhub.sha', context)).toThrow('Unknown context');
});
