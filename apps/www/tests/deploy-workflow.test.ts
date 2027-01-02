import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

/**
 * Proves the deploy workflow's supersession policy, because nothing else can.
 *
 * `.github/workflows/deploy.yml` is the one file in that directory carrying its
 * own body, and the only rules it states about which build wins a race live in
 * `concurrency` — evaluated by the runner before a job starts, so no script can
 * be asked what it decided. The alternative to this file is a comment claiming
 * a behaviour that is exercised once, in production, during exactly the burst
 * of pushes nobody is watching.
 *
 * So the workflow is read as GitHub reads it: the expressions are evaluated
 * against the trigger contexts, and what falls out is checked against the
 * deploy policy. The evaluator below understands one expression shape
 * and THROWS on anything else — an unreadable expression has to fail this test,
 * never quietly pass it.
 */

/** The `github` context a run carries, reduced to what this workflow reads. */
interface RunContext {
  event_name: string;
  head_commit_message: string;
  sha: string;
  run_id: string;
}

interface Step {
  if?: string;
  uses?: string;
  name?: string;
  run?: string;
  id?: string;
  background?: boolean;
  wait?: string;
  with?: Record<string, string | number | boolean>;
  env?: Record<string, string>;
}

interface Job {
  env?: Record<string, string>;
  if?: string;
  needs?: string | string[];
  outputs?: Record<string, string>;
  concurrency?: { group: string; 'cancel-in-progress': boolean };
  environment?: { name: string } | string;
  'timeout-minutes'?: number;
  uses?: string;
  with?: Record<string, string | number>;
  steps: Step[];
}

interface Workflow {
  on: Record<string, unknown> & {
    workflow_call?: {
      outputs: Record<string, { value: string }>;
      inputs: Record<
        string,
        { type: string; required?: boolean; default?: string | boolean }
      >;
    };
  };
  env?: Record<string, string>;
  concurrency?: unknown;
  jobs: Record<string, Job>;
  [key: string]: unknown;
}

const workflow = parse(
  readFileSync(
    fileURLToPath(
      new URL('../../../.github/workflows/deploy.yml', import.meta.url)
    ),
    'utf8'
  )
) as Workflow;
const split = parse(
  readFileSync(
    new URL('../../../.github/workflows/duxt-build.yml', import.meta.url),
    'utf8'
  )
) as Workflow;

describe('Mermaid browser in the split workflow', () => {
  it('resolves Chrome before each Nuxt build only when the caller opts in', () => {
    expect(split.on.workflow_call?.inputs['mermaid-browser']).toMatchObject({
      type: 'boolean',
      default: false
    });
    expect(split.env?.DUXT_MERMAID_REQUIRE_BROWSER).toBe('1');

    const root = mkdtempSync(join(tmpdir(), 'deploy-mermaid-'));
    try {
      const chrome = join(root, 'google-chrome');
      const githubEnv = join(root, 'env');
      writeFileSync(chrome, '#!/bin/sh\n', { mode: 0o755 });
      for (const [job, operation] of [
        ['inventory', 'inventory'],
        ['render', 'render'],
        ['build', 'assemble']
      ] as const) {
        const steps = split.jobs[job]!.steps;
        const selection = steps.findIndex(
          (step) => step.if === 'inputs.mermaid-browser'
        );
        expect(selection).toBeGreaterThanOrEqual(0);
        expect(selection).toBeLessThan(
          steps.findIndex((step) =>
            step.run?.includes(`pnpm exec duxt prerender ${operation}`)
          )
        );
        const command = steps[selection]?.run;
        if (!command) throw new Error(`Missing browser selection in ${job}`);
        const run = (path: string) =>
          spawnSync('/bin/bash', ['-e', '-o', 'pipefail', '-c', command], {
            env: { PATH: path, GITHUB_ENV: githubEnv },
            encoding: 'utf8'
          });

        writeFileSync(githubEnv, '');
        const missing = run('');
        expect(missing.status).toBe(1);
        expect(missing.stdout).toContain('::error::mermaid-browser requires');
        expect(readFileSync(githubEnv, 'utf8')).toBe('');

        expect(run(root).status).toBe(0);
        expect(readFileSync(githubEnv, 'utf8')).toBe(
          `DUXT_BROWSER=${chrome}\n`
        );
      }
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  });
});

/** One operand: a single-quoted literal, or a field of the `github` context. */
const deployAction = parse(
  readFileSync(
    new URL(
      '../../../packages/duxt/actions/deploy/action.yml',
      import.meta.url
    ),
    'utf8'
  )
) as { runs: { steps: Step[] } };

function operand(token: string, github: RunContext): string {
  const literal = /^'(.*)'$/.exec(token);
  if (literal) return literal[1]!;

  const field = /^github\.(\w+)$/.exec(token);
  if (field && field[1]! in github) return github[field[1] as keyof RunContext];

  throw new Error(`deploy.yml uses an operand this test cannot read: ${token}`);
}

/**
 * `a == b && x || y` — GitHub's ternary idiom, and the only shape allowed here,
 * chained as `a == b && x || c == d && y || z`. Every branch is a non-empty
 * string, so an `||` never picks up a falsy `x`.
 */
function evaluate(expression: string, github: RunContext): string {
  const body = expression.trim();
  const ternary = /^(\S+) == (\S+) && (\S+) \|\| (.+)$/.exec(body);
  if (!ternary) return operand(body, github);

  const [, left, right, whenTrue, rest] = ternary;
  return operand(left!, github) === operand(right!, github)
    ? operand(whenTrue!, github)
    : evaluate(rest!, github);
}

/** A YAML scalar with `${{ … }}` holes in it, resolved for one run. */
function interpolate(template: string, github: RunContext): string {
  return template.replaceAll(/\$\{\{(.+?)\}\}/g, (_, expression: string) =>
    evaluate(expression, github)
  );
}

function push(sha: string, runId: string): RunContext {
  return {
    event_name: 'push',
    head_commit_message: 'fix(page): correct the title',
    sha,
    run_id: runId
  };
}

function dispatch(runId: string): RunContext {
  return {
    event_name: 'workflow_dispatch',
    head_commit_message: '',
    sha: 'ccc',
    run_id: runId
  };
}

function release(runId: string, sha = 'ddd'): RunContext {
  return {
    event_name: 'release',
    head_commit_message: '',
    sha,
    run_id: runId
  };
}

const build = () => workflow.jobs.build!;
const assembly = () => split.jobs.build!;
const publish = () => workflow.jobs.publish!;
const resolveDeploy = () => workflow.jobs.resolve!;

function resolves(github: RunContext): boolean {
  const condition = resolveDeploy().if?.replaceAll(/\s+/g, ' ').trim();
  const expected =
    "${{ github.event_name != 'push' || " +
    "!startsWith(github.event.head_commit.message, 'chore(main): release') " +
    "&& !startsWith(github.event.head_commit.message, 'chore: release') }}";

  if (condition !== expected) {
    throw new Error(
      'deploy.yml uses a resolution condition this test cannot read'
    );
  }

  return (
    github.event_name !== 'push' ||
    (!github.head_commit_message.startsWith('chore(main): release') &&
      !github.head_commit_message.startsWith('chore: release'))
  );
}

interface ReleaseResult {
  status: number | null;
  stderr: string;
  output: string;
}

function withRelease(
  released: Record<string, string>,
  check: (event: (tag: string) => ReleaseResult) => void
) {
  const root = mkdtempSync(join(tmpdir(), 'deploy-release-'));
  const output = join(root, 'outputs');
  const components = [
    'duxt-gallery',
    'duxt',
    'duxt-api-reference',
    'duxt-consent'
  ];
  const git = (...args: string[]) =>
    execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_CONFIG_NOSYSTEM: '1'
      }
    }).trim();

  try {
    git('init', '-q');
    git('config', 'user.name', 'Release fixture');
    git('config', 'user.email', 'fixture@example.com');
    mkdirSync(join(root, 'scripts'));
    copyFileSync(
      new URL('../../../scripts/select-deploy-release.py', import.meta.url),
      join(root, 'scripts/select-deploy-release.py')
    );
    writeFileSync(
      join(root, 'bumpthis.toml'),
      `latest-release = "duxt"\n[version-families]\nduxt = ${JSON.stringify(components)}\n` +
        components
          .map(
            (name) =>
              `[components.${name}]\npath = "packages/${name}"\ntag-template = "${name}@v{version}"\n`
          )
          .join('')
    );
    for (const name of components) {
      const directory = join(root, 'packages', name);
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, 'package.json'), '{"version":"0.25.0"}');
    }
    git('add', '.');
    git('commit', '-qm', 'previous release');
    const parent = git('rev-parse', 'HEAD');
    for (const [name, version] of Object.entries(released))
      writeFileSync(
        join(root, 'packages', name, 'package.json'),
        JSON.stringify({ version })
      );
    git('add', '.');
    git('commit', '-qm', 'release versions');
    const commit = git(
      'commit-tree',
      'HEAD^{tree}',
      '-p',
      parent,
      '-p',
      'HEAD',
      '-m',
      'release merge'
    );

    const select = resolveDeploy().steps.find((step) => step.id === 'release');
    if (!select?.run) throw new Error('Missing release selection command');
    const checkout = resolveDeploy().steps.find((step) =>
      step.uses?.startsWith('actions/checkout@')
    );
    expect(checkout?.if).toBe("github.event_name == 'release'");
    expect(checkout?.with).toMatchObject({
      ref: '${{ github.sha }}',
      'fetch-depth': 2,
      'persist-credentials': false
    });
    expect(select.if).toBe("github.event_name == 'release'");
    expect(select.env?.RELEASE_TAG).toBe(
      '${{ github.event.release.tag_name }}'
    );
    check((tag) => {
      writeFileSync(output, '');
      const result = spawnSync(
        'bash',
        ['-e', '-o', 'pipefail', '-c', select.run!],
        {
          cwd: root,
          env: {
            ...process.env,
            GITHUB_SHA: commit,
            RELEASE_TAG: tag,
            GITHUB_OUTPUT: output
          },
          encoding: 'utf8'
        }
      );
      return {
        status: result.status,
        stderr: result.stderr,
        output: readFileSync(output, 'utf8')
      };
    });
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
}

describe('deploy build supersession', () => {
  it('leaves a release commit to the build that can see its tag', () => {
    const scoped = push('aaa', '1');
    scoped.head_commit_message = 'chore(main): release 1.2.3 (#42)';
    const unscoped = push('bbb', '2');
    unscoped.head_commit_message = 'chore: release 1.2.3';

    expect(resolves(scoped)).toBe(false);
    expect(resolves(unscoped)).toBe(false);
    expect(resolves(push('ccc', '3'))).toBe(true);
    expect(resolves(release('4'))).toBe(true);
    expect(resolves(dispatch('5'))).toBe(true);
  });

  it('leaves a running release alone when only the starters follow it', () => {
    expect(workflow.on.push).toEqual({
      branches: ['main'],
      'paths-ignore': ['starters/**']
    });

    // Only while neither site reads them: what the sites and the layers name is
    // their address on GitHub.
    const mentions = execFileSync(
      'git',
      [
        'grep',
        '--no-color',
        '-hoIE',
        '[^ ]*starters/[^ ]*',
        '--',
        'apps',
        'packages',
        ':!**/tests/**',
        ':!**/scripts/**'
      ],
      {
        cwd: fileURLToPath(new URL('../../../', import.meta.url)),
        encoding: 'utf8'
      }
    )
      .trim()
      .split('\n');
    expect(mentions).not.toEqual([]);
    expect(
      mentions.filter(
        (mention) =>
          !/kirchDev\/duxt\/(?:tree\/main\/)?starters\//.test(mention)
      )
    ).toEqual([]);
  });

  it('starts one build for the four component releases of 0.26.0', () => {
    const published = [
      'duxt-api-reference',
      'duxt-consent',
      'duxt',
      'duxt-gallery'
    ];
    const released = Object.fromEntries(
      published.map((name) => [name, '0.26.0'])
    );
    withRelease(released, (event) => {
      const tags = published.map((name) => `${name}@v0.26.0`);
      expect(
        tags.filter((tag) => {
          const result = event(tag);
          expect(result.status, result.stderr).toBe(0);
          return result.output === 'deploy=true\n';
        })
      ).toEqual(['duxt@v0.26.0']);
      expect(event('duxt@v0.26.0').output).toBe('deploy=true\n');
    });

    const source = resolveDeploy().steps.find((step) => step.id === 'source');
    expect(source?.if).toBe(
      "github.event_name != 'release' || steps.release.outputs.deploy == 'true'"
    );
    expect(resolveDeploy().outputs?.sha).toBe(
      '${{ steps.source.outputs.sha }}'
    );
    expect(build().needs).toBe('resolve');
    expect(build().if).toBe("${{ needs.resolve.outputs.sha != '' }}");
    const demo = workflow.jobs['build-demo'];
    expect(demo?.needs).toBe('resolve');
    expect(demo?.if).toBe(
      "${{ !inputs.measure && needs.resolve.outputs.sha != '' }}"
    );
  });

  it('lets the first released companion in family order deploy', () => {
    withRelease(
      { 'duxt-consent': '0.26.0', 'duxt-gallery': '0.26.0' },
      (event) => {
        expect(event('duxt-consent@v0.26.0')).toEqual({
          status: 0,
          stderr: '',
          output: 'deploy=false\n'
        });
        expect(event('duxt-gallery@v0.26.0')).toEqual({
          status: 0,
          stderr: '',
          output: 'deploy=true\n'
        });
      }
    );
  });

  it('fails resolution when the release tag disagrees with the merge', () => {
    withRelease({ duxt: '0.26.0' }, (event) => {
      const result = event('duxt@v0.25.0');
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('does not match a version changed');
      expect(result.output).toBe('');
    });
  });

  it('fails resolution when released family members have different versions', () => {
    withRelease({ duxt: '0.26.0', 'duxt-gallery': '0.27.0' }, (event) => {
      const result = event('duxt@v0.26.0');
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('released at different versions');
      expect(result.output).toBe('');
    });
  });

  it('puts two pushes to main in one group that cancels the older build', () => {
    // The complaint on #46: a running build finishes even though its commit is
    // already stale, and the newest state waits behind it. Same group plus
    // cancel-in-progress is what GitHub needs to drop the stale one.
    const concurrency = build().concurrency!;
    const first = interpolate(concurrency.group, push('aaa', '1'));
    const second = interpolate(concurrency.group, push('bbb', '2'));

    expect(first).toBe(second);
    expect(concurrency['cancel-in-progress']).toBe(true);
  });

  it('leaves each manual run in a group separate from automatic builds', () => {
    const { group } = build().concurrency!;

    expect(interpolate(group, dispatch('7'))).not.toBe(
      interpolate(group, push('aaa', '1'))
    );
    expect(interpolate(group, dispatch('7'))).not.toBe(
      interpolate(group, release('9', 'eee'))
    );
    expect(interpolate(group, dispatch('7'))).not.toBe(
      interpolate(group, dispatch('8'))
    );
  });

  it('puts pushes and published releases in the same build group', () => {
    const { group } = build().concurrency!;

    expect(interpolate(group, release('9', 'eee'))).toBe(
      interpolate(group, push('aaa', '1'))
    );
  });

  it('lets a selected release supersede an older selected release', () => {
    const { group } = build().concurrency!;

    expect(interpolate(group, release('9', 'eee'))).toBe(
      interpolate(group, release('11', 'fff'))
    );
  });
});

/** What main receives. A release is its merge and, once the tag exists, an event. */
type Arrival = 'site' | 'starters' | 'both' | 'merge' | 'release';
const ARRIVALS: Arrival[] = ['site', 'starters', 'both', 'merge', 'release'];

const CHANGED: Record<Exclude<Arrival, 'release'>, string[]> = {
  site: ['docs/01.getting-started/1.installation.md'],
  starters: ['starters/default/package.json'],
  both: ['starters/default/package.json', 'apps/www/app/app.config.ts'],
  merge: ['packages/duxt/CHANGELOG.md', 'packages/duxt/package.json']
};

interface Policy {
  ignored: string[];
  build: NonNullable<Job['concurrency']>;
  publish: NonNullable<Job['concurrency']>;
}

const policy = (suffix = ''): Policy => ({
  ignored:
    (workflow.on.push as { 'paths-ignore'?: string[] })['paths-ignore'] ?? [],
  build: workflow.jobs[`build${suffix}`]!.concurrency!,
  publish: workflow.jobs[`publish${suffix}`]!.concurrency!
});

/** GitHub skips a push only when every changed file matches `paths-ignore`. */
function startsDeploy(arrival: Arrival, ignored: string[]): boolean {
  if (arrival === 'release') return true;

  const directories = ignored.map((pattern) => {
    const directory = /^([\w-]+\/)\*\*$/.exec(pattern)?.[1];
    if (!directory)
      throw new Error(
        `deploy.yml uses a filter this test cannot read: ${pattern}`
      );
    return directory;
  });
  const github = push('aaa', '1');
  if (arrival === 'merge')
    github.head_commit_message = 'chore: release main (#1)';
  return (
    resolves(github) &&
    !CHANGED[arrival].every((file) =>
      directories.some((directory) => file.startsWith(directory))
    )
  );
}

/**
 * Plays a burst through in every order its runs can progress, with GitHub's
 * rules for a concurrency group: one job runs, one waits, and a newer one
 * replaces the waiting one, or both under `cancel-in-progress`. Returns what
 * went wrong in any of those orders.
 */
function faults(burst: Arrival[], rules: Policy): string[] {
  interface Run {
    github: RunContext;
    commit: number;
    job: 'resolve' | 'build' | 'publish' | 'ended';
    waits?: boolean;
    /** What the build will publish, and how much had arrived when it started. */
    site?: string;
    since?: number;
  }
  interface State {
    arrived: number;
    commit: number;
    tags: number;
    live: string;
    runs: Run[];
  }
  const found = new Set<string>();
  const seen = new Set<string>();

  const peers = (state: State, run: Run, job: 'build' | 'publish') => {
    const group = (other: Run) => interpolate(rules[job].group, other.github);
    return state.runs.filter(
      (other) =>
        other !== run && other.job === job && group(other) === group(run)
    );
  };
  const enter = (state: State, run: Run, job: 'build' | 'publish') => {
    for (const other of peers(state, run, job)) {
      if (!other.waits && !rules[job]['cancel-in-progress']) continue;
      if (job === 'publish' && !other.waits)
        found.add('a running publication was cancelled');
      if (other.site === run.site && Number(run.github.run_id) > other.since!)
        found.add('a build was thrown away for the same site');
      other.job = 'ended';
    }
    run.waits = peers(state, run, job).length > 0;
    run.job = job;
  };

  const visit = (state: State) => {
    const key = JSON.stringify(state);
    if (seen.has(key)) return;
    seen.add(key);

    const next = (change: (after: State) => void) => {
      const after = structuredClone(state);
      change(after);
      visit(after);
    };
    const arrival = burst[state.arrived];
    if (arrival)
      next((after) => {
        after.arrived++;
        if (arrival === 'release') after.tags++;
        else if (arrival !== 'starters') after.commit++;
        if (!startsDeploy(arrival, rules.ignored)) return;
        const id = String(after.arrived);
        after.runs.push({
          github: arrival === 'release' ? release(id) : push('aaa', id),
          commit: after.commit,
          job: 'resolve'
        });
      });
    // Runs resolve in the order they started in. A release takes the head that
    // main has by then, and a build sees the tags that exist when it starts.
    const resolving = state.runs.findIndex(({ job }) => job === 'resolve');
    if (resolving >= 0)
      next((after) => {
        const run = after.runs[resolving]!;
        if (run.github.event_name === 'release') run.commit = after.commit;
        run.site = `commit ${run.commit}, ${after.tags} tags`;
        run.since = after.arrived;
        enter(after, run, 'build');
      });
    for (const [index, { job, waits }] of state.runs.entries()) {
      if (waits || (job !== 'build' && job !== 'publish')) continue;
      next((after) => {
        const run = after.runs[index]!;
        const follower = peers(after, run, job).find((other) => other.waits);
        if (follower) follower.waits = false;
        if (job === 'build') return enter(after, run, 'publish');
        after.live = run.site!;
        run.job = 'ended';
      });
    }

    if (
      !arrival &&
      state.runs.every(({ job }) => job === 'ended') &&
      state.live !== `commit ${state.commit}, ${state.tags} tags`
    )
      found.add('the newest site is not live');
  };
  visit({
    arrived: 0,
    commit: 0,
    tags: 0,
    live: 'commit 0, 0 tags',
    runs: []
  });
  return [...found].sort();
}

/** Every burst of that length in which each release follows a merge of its own. */
function bursts(length: number): Arrival[][] {
  let all: Arrival[][] = [[]];
  for (let position = 0; position < length; position++)
    all = all.flatMap((burst) => ARRIVALS.map((next) => [...burst, next]));
  return all.filter((burst) => {
    let open = 0;
    for (const arrival of burst) {
      if (arrival === 'merge') open++;
      if (arrival === 'release' && --open < 0) return false;
    }
    return open === 0;
  });
}

describe('bursts of pushes and releases', () => {
  it('starts a deploy for the starters only together with other files', () => {
    const started = (...burst: Arrival[]) =>
      burst.filter((arrival) => startsDeploy(arrival, policy().ignored));

    expect(started('both')).toEqual(['both']);
    expect(started('site', 'starters')).toEqual(['site']);
    expect(started('merge', 'starters', 'release')).toEqual(['release']);

    // GitHub compares no more than the first 300 files of a push with the
    // filter, so that many starter files could hide a change to the site.
    const starters = execFileSync('git', ['ls-files', 'starters'], {
      cwd: fileURLToPath(new URL('../../../', import.meta.url)),
      encoding: 'utf8'
    })
      .trim()
      .split('\n');
    expect(starters).toContain('starters/default/package.json');
    expect(starters.length).toBeLessThan(300);
  });

  it.each([
    ['www', ''],
    ['demo', '-demo']
  ])('leave the newest %s live and no publication cancelled', (_, suffix) => {
    const broken = [1, 2, 3, 4]
      .flatMap(bursts)
      .map((burst) => [burst.join(' → '), ...faults(burst, policy(suffix))])
      .filter(([, ...found]) => found.length > 0);

    expect(broken).toEqual([]);
  });

  it('fail under rules that would lose or repeat a deploy', () => {
    const rules = policy();

    expect(
      faults(['merge', 'release', 'starters'], { ...rules, ignored: [] })
    ).toEqual(['a build was thrown away for the same site']);
    expect(faults(['site'], { ...rules, ignored: ['docs/**'] })).toEqual([
      'the newest site is not live'
    ]);
    expect(
      faults(['site', 'site'], {
        ...rules,
        publish: { ...rules.publish, 'cancel-in-progress': true }
      })
    ).toEqual(['a running publication was cancelled']);
  });
});

describe('deploy publication', () => {
  it('passes the optional PostHog project key to the www and demo builds', () => {
    const repositoryVariable = '${{ vars.POSTHOG_PROJECT_TOKEN }}';
    expect(build().with?.['posthog-key']).toBe(repositoryVariable);
    const input = split.on.workflow_call?.inputs['posthog-key'];
    expect(input?.type).toBe('string');
    expect(input?.required).not.toBe(true);
    for (const [job, operation] of [
      ['inventory', 'inventory'],
      ['render', 'render'],
      ['build', 'assemble']
    ] as const) {
      const step = split.jobs[job]?.steps.find(({ run }) =>
        run?.includes(`duxt prerender ${operation}`)
      );
      expect(step?.env?.DUXT_POSTHOG_KEY).toBe('${{ inputs.posthog-key }}');
    }
    const demo = workflow.jobs['build-demo']?.steps.find(({ run }) =>
      run?.includes('pnpm --filter demo build:cf')
    );
    expect(demo?.env?.DUXT_POSTHOG_KEY).toBe(repositoryVariable);
  });

  it('enables early preparation only for the matching www caller on its first attempt', () => {
    const inventory = split.jobs.inventory!;
    expect(inventory.outputs?.overlap).toBe(
      '${{ steps.plan.outputs.overlap }}'
    );
    const script = inventory.steps.find((step) => step.id === 'plan')!.run!;
    const deploy = 'kirchDev/duxt/.github/workflows/deploy.yml@refs/heads/main';
    for (const [www, attempt, caller, scripts, expected] of [
      ['true', '1', deploy, true, true],
      ['true', '2', deploy, true, false],
      ['true', '1', deploy, false, false],
      ['false', '1', deploy, true, false],
      ['true', '1', deploy.replace('deploy.yml', 'other.yml'), true, false]
    ] as const) {
      const root = mkdtempSync(join(tmpdir(), 'duxt-choose-build-'));
      try {
        mkdirSync(join(root, 'plan'));
        writeFileSync(
          join(root, 'plan/plan.json'),
          JSON.stringify({ parts: 2, routes: [] })
        );
        if (scripts) {
          mkdirSync(join(root, 'scripts'));
          for (const name of ['prepare-assembly', 'wait-for-render'])
            writeFileSync(join(root, 'scripts', name + '.ts'), '');
        }
        const output = join(root, 'chosen');
        execFileSync(
          'bash',
          ['-eo', 'pipefail', '-c', 'pnpm() { return 0; }\n' + script],
          {
            cwd: root,
            env: {
              PATH: process.env.PATH,
              RUNNER_TEMP: root,
              PARTS: '2',
              GITHUB_REPOSITORY: 'kirchDev/duxt',
              GITHUB_OUTPUT: output,
              GITHUB_WORKFLOW_REF: caller,
              GITHUB_RUN_ATTEMPT: attempt,
              GITHUB_RUN_ID: '21',
              DUXT_WWW: www
            }
          }
        );
        const lines = readFileSync(output, 'utf8').split('\n');
        expect(lines).toContain('matrix=[1,2]');
        expect(lines.includes('overlap=true')).toBe(expected);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  });

  it('returns the result of the active assembly and cannot publish a deferred one', () => {
    const values = split.on.workflow_call!.outputs;
    for (const key of [
      'artifact',
      'archive-sha256',
      'build-ms',
      'routes-ms',
      'seo-ms',
      'pack-ms',
      'packed-at',
      'shipped-at'
    ]) {
      expect(assembly().outputs?.[key]).toBeTruthy();
      expect(values[key]?.value).toBe(
        '${{ jobs.build.outputs.' +
          key +
          ' || jobs.overlap.outputs.' +
          key +
          ' }}'
      );
    }
    const steps = split.jobs.overlap!.steps;
    expect(steps.find((step) => step.id === 'assemble')?.run).toContain(
      'echo "deferred=true"'
    );
    for (const name of [
      'Collect successful route timings',
      'Save successful route timings',
      'Save pruned OG images',
      'Validate the site assets',
      'Stage validated rendered pages',
      'Pack the build',
      'Upload the validated assembly',
      'Record artifact upload completion',
      'Test the Wrangler deployment'
    ]) {
      expect(steps.find((step) => step.name === name)?.if, name).toContain(
        "steps.assemble.outputs.deferred != 'true'"
      );
    }
  });

  it('gates the overlapping build on every render job and the assembly result', () => {
    const early = split.jobs.overlap!;
    const enabled = "needs.inventory.outputs.overlap == 'true'";
    expect(early.needs).toBe('inventory');
    expect(early.if).toBe(enabled);
    expect(early.env?.PREPARE_DURING_RENDER).toBe('true');
    expect(assembly().env?.PREPARE_DURING_RENDER).toBeUndefined();
    expect(assembly().if?.replace(/\s+/g, ' ')).toBe(
      "${{ !cancelled() && needs.inventory.result == 'success' && needs.render.result == 'success' && (needs.overlap.result == 'skipped' || (needs.overlap.result == 'success' && needs.overlap.outputs.deferred == 'true')) }}"
    );
    expect(early.outputs?.deferred).toBe(
      '${{ steps.assemble.outputs.deferred }}'
    );
    expect(early.steps).toEqual(assembly().steps);
    expect(early.outputs).toEqual(assembly().outputs);
    expect(early['timeout-minutes']).toBe(assembly()['timeout-minutes']);
    const { steps } = early;
    const assemble = steps.findIndex((step) => step.id === 'assemble');
    const batch = steps.findIndex((step) => step.id === 'batch');
    const first = steps.findIndex(
      (step) => step.name === 'Download the first completed www shards'
    );
    const partial = steps.findIndex((step) => step.env?.PARTIAL === 'true');
    const barrier = steps.findIndex(
      (step) => step.run === 'node apps/www/scripts/wait-for-render.ts'
    );
    const receive = steps.findIndex(
      (step) => step.name === 'Download completed www shards'
    );
    const handover = steps.findIndex(
      (step) =>
        step.name === 'Hand the complete shard directory to the waiting build'
    );
    const completed = steps.findIndex((step) => step.wait === 'assemble');
    const validation = steps.findIndex((step) => step.id === 'validate');
    expect(steps[assemble]?.background).toBe(true);
    expect(steps[assemble]?.run).toContain('--wait-for-shards');
    expect(steps[assemble]?.env).not.toHaveProperty('GH_TOKEN');
    expect(steps[barrier]?.env?.PARTS).toBe(
      '${{ needs.inventory.outputs.matrix }}'
    );
    expect(steps[batch]?.env).toEqual(steps[barrier]?.env);
    expect(steps[batch]?.run).toBe(
      'node apps/www/scripts/wait-for-render.ts --first'
    );
    expect(steps[batch]?.if).toBe("env.PREPARE_DURING_RENDER == 'true'");
    expect(steps[barrier]?.if).toBe(
      "env.PREPARE_DURING_RENDER == 'true' && steps.batch.outputs.deferred != 'true'"
    );
    expect(steps[barrier]?.id).toBe('barrier');
    expect(steps[barrier]?.env?.ASSEMBLY_UPTIME).toBe(
      '${{ steps.start.outputs.uptime }}'
    );
    for (const step of [receive, handover])
      expect(steps[step]?.if).toBe("steps.barrier.outputs.ready == 'true'");
    for (const step of [first, partial])
      expect(steps[step]?.if).toBe("steps.batch.outputs.first != ''");
    expect(steps[handover]?.env?.PRELOADED).toBe(
      '${{ steps.batch.outputs.first }}'
    );
    const normal = steps.find((step) => step.id === 'archives')!;
    expect(normal.if).toBe("env.PREPARE_DURING_RENDER != 'true'");
    expect(
      steps.find((step) => step.name === 'Unpack numbered shards')?.if
    ).toBe(normal.if);
    const prefix = 'duxt-shard-${{ github.run_id }}-${{ github.run_attempt }}-';
    expect(normal.with?.pattern).toBe(prefix + '*');
    for (const [step, pattern] of [
      [first, '${{ steps.batch.outputs.first }}'],
      [receive, '${{ steps.batch.outputs.rest }}']
    ] as const) {
      expect(steps[step]?.with).toEqual({
        ...normal.with,
        pattern: prefix + pattern
      });
      expect(steps[step]?.uses).toBe(normal.uses);
    }
    for (const [left, right] of [
      [assemble, batch],
      [batch, first],
      [first, partial],
      [partial, barrier],
      [barrier, receive],
      [receive, handover],
      [handover, completed],
      [completed, validation]
    ] as const) {
      expect(right).toBeGreaterThan(left);
    }
  });

  it.each(['missing', 'corrupt', 'complete', 'split', 'partial', 'duplicate'])(
    'publishes the shard directory atomically for a %s transfer',
    (mode) => {
      const unpack = assembly().steps.find(
        (step) => step.name === 'Unpack numbered shards'
      );
      const early = assembly().steps.find(
        (step) =>
          step.name === 'Hand the complete shard directory to the waiting build'
      );
      expect(early?.run).toBe(unpack?.run);
      const root = mkdtempSync(join(tmpdir(), 'deploy-shards-'));
      try {
        for (const dir of ['archives', 'part', 'plan'])
          mkdirSync(join(root, dir));
        writeFileSync(join(root, 'plan/plan.json'), '{"parts":2}');
        writeFileSync(join(root, 'part/part.json'), 'complete');
        const archive = (index: number) =>
          join(root, 'archives', `shard-${index}.tar.zst`);
        execFileSync('tar', ['--zstd', '-cf', archive(1), '-C', root, 'part']);
        const batched = ['split', 'partial', 'duplicate'].includes(mode);
        const env = { PATH: process.env.PATH, RUNNER_TEMP: root };
        if (batched) {
          const preload = assembly().steps.find(
            (step) => step.env?.PARTIAL === 'true'
          );
          execFileSync('bash', ['-eo', 'pipefail', '-c', preload!.run!], {
            env: { ...env, PARTIAL: 'true' }
          });
          expect(existsSync(join(root, 'incoming/1/part.json'))).toBe(true);
          expect(existsSync(join(root, 'shards'))).toBe(false);
          mkdirSync(join(root, 'archives'));
          if (mode !== 'partial')
            execFileSync('tar', [
              '--zstd',
              '-cf',
              archive(2),
              '-C',
              root,
              'part'
            ]);
          if (mode === 'duplicate') copyFileSync(archive(2), archive(1));
        }
        if (mode === 'complete') copyFileSync(archive(1), archive(2));
        if (mode === 'corrupt') writeFileSync(archive(2), 'truncated');
        const result = spawnSync(
          'bash',
          ['-eo', 'pipefail', '-c', early!.run!],
          {
            env: { ...env, PRELOADED: batched ? '@(1)' : '' }
          }
        );
        const complete = mode === 'complete' || mode === 'split';
        expect(result.status === 0).toBe(complete);
        expect(existsSync(join(root, 'shards'))).toBe(complete);
        if (complete)
          for (const id of ['1', '2'])
            expect(
              readFileSync(join(root, 'shards', id, 'part.json'), 'utf8')
            ).toBe('complete');
      } finally {
        rmSync(root, { force: true, recursive: true });
      }
    }
  );

  it('requires the complete render matrix before assembling and validating www', () => {
    expect(build().uses).toBe('./.github/workflows/duxt-build.yml');
    expect(split.jobs.render?.needs).toBe('inventory');
    expect(assembly().needs).toEqual(['inventory', 'render', 'overlap']);
    const steps = assembly().steps;
    const assemble = steps.findIndex((step) =>
      step.run?.includes('duxt prerender assemble')
    );
    const upload = steps.findIndex((step) =>
      step.uses?.startsWith('actions/upload-artifact@')
    );
    expect(assemble).toBeGreaterThanOrEqual(0);
    expect(upload).toBeGreaterThan(assemble);
    expect(workflow.jobs.validate).toBeUndefined();
    const validate = steps.findIndex((step) => step.id === 'validate');
    const save = steps.findIndex(
      (step) => step.name === 'Save validated rendered pages'
    );
    expect(steps[validate]?.if).toBe(
      "env.DUXT_WWW == 'true' && steps.assemble.outputs.deferred != 'true'"
    );
    expect(steps[validate]?.run).toContain('check:routes');
    expect(steps[validate]?.run).toContain('check:seo:static --split');
    expect(steps[validate]?.run).toContain('check:links');
    for (const check of ['routes', 'seo', 'links'])
      expect(steps[validate]?.run).toContain(`wait "$${check}" || status=1`);
    expect(validate).toBeGreaterThan(assemble);
    expect(save).toBeGreaterThan(validate);
    expect(upload).toBeGreaterThan(save);
    const staged = steps.findIndex((step) =>
      step.run?.includes('stage-page-cache.ts')
    );
    const waited = steps.findIndex((step) => step.wait === 'validate');
    const prune = steps.findIndex(
      (step) => step.uses === './.github/actions/save-deploy-og-cache'
    );
    expect(steps[validate]?.background).toBe(true);
    expect(prune).toBeGreaterThan(validate);
    expect(waited).toBeGreaterThan(prune);
    expect(staged).toBeGreaterThan(waited);
    expect(save).toBeGreaterThan(staged);
  });

  it('collects shards with and without literal OG cache files', () => {
    const collect = assembly().steps.find(
      (step) => step.name === 'Collect the shard OG caches for assembly'
    )!;
    const root = mkdtempSync(join(tmpdir(), 'duxt-collect-'));
    const site = join(root, 'site');
    const cache = join(site, '.cache/og-image');
    try {
      for (const id of ['1', '2']) {
        const part = join(root, 'shards', id);
        mkdirSync(join(part, 'og-cache'), { recursive: true });
        writeFileSync(join(part, 'og-cache/.duxt-fingerprint'), 'renderer');
        writeFileSync(join(part, 'og-witness.jsonl'), id + '\n');
        if (id === '2') writeFileSync(join(part, 'og-cache/entry'), 'literal');
      }
      execFileSync('bash', ['-e', '-c', collect.run!], {
        env: { ...process.env, RUNNER_TEMP: root, SITE: site }
      });
      expect(readFileSync(join(root, 'www-og-usage.jsonl'), 'utf8')).toBe(
        '1\n2\n'
      );
      expect(readFileSync(join(cache, '.duxt-fingerprint'), 'utf8')).toBe(
        'renderer'
      );
      expect(readFileSync(join(cache, 'entry'), 'utf8')).toBe('literal');
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  });

  it('carries the OG witness into the next generation as the prune left it', () => {
    const steps = assembly().steps;
    const prune = steps.findIndex(
      (step) => step.uses === './.github/actions/save-deploy-og-cache'
    );
    const attach = steps.findIndex((step) =>
      step.run?.includes('.output/.duxt-og-witness.jsonl')
    );
    expect(prune).toBeGreaterThanOrEqual(0);
    expect(attach).toBeGreaterThan(prune);
    expect(steps[attach]?.run).toBe(
      'cp "$RUNNER_TEMP/www-og-usage.jsonl" "$SITE/.output/.duxt-og-witness.jsonl"'
    );
    expect(
      readFileSync(
        new URL(
          '../../../.github/actions/save-deploy-og-cache/action.yml',
          import.meta.url
        ),
        'utf8'
      )
    ).toContain(
      'deploy-og-cache.ts apps/www "$RUNNER_TEMP/www-og-usage.jsonl"'
    );
  });

  it('withholds a baseline finding only in a measurement, after the upload', () => {
    const steps = assembly().steps;
    const control = steps.findIndex((step) =>
      step.run?.includes('check:links --withhold-reused')
    );
    const upload = steps.findIndex((step) =>
      step.uses?.startsWith('actions/upload-artifact@')
    );
    expect(steps[control]?.if).toBe(
      "env.DUXT_WWW == 'true' && steps.assemble.outputs.deferred != 'true' && github.event.inputs.measure == 'true'"
    );
    expect(control).toBeGreaterThan(upload);
    expect(
      steps.filter((step) => step.run?.includes('check:links'))
    ).toHaveLength(2);
  });

  it('round-trips the Worker and a hidden public file through one archive', () => {
    const upload = assembly().steps.find((step) =>
      step.uses?.startsWith('actions/upload-artifact@')
    );
    const download = deployAction.runs.steps.find((step) =>
      step.uses?.startsWith('actions/download-artifact@')
    );
    const pack = assembly().steps.find(
      (step) => step.name === 'Pack the build'
    );
    const unpack = deployAction.runs.steps.find((step) => step.id === 'unpack');
    expect(upload?.with).toMatchObject({
      name: '${{ steps.pack.outputs.artifact }}',
      path: '${{ runner.temp }}/duxt-output.tar.zst',
      'compression-level': 0
    });
    expect(download?.with?.name).toBe('${{ inputs.artifact }}');
    expect(download?.with?.path).toBe('${{ steps.prepare.outputs.directory }}');
    const root = mkdtempSync(join(tmpdir(), 'deploy-artifact-'));
    try {
      const buildDir = join(root, 'build');
      const publishDir = join(root, 'publish');
      mkdirSync(join(buildDir, 'apps/www/.output/server'), { recursive: true });
      mkdirSync(join(buildDir, 'apps/www/.output/public/.well-known'), {
        recursive: true
      });
      mkdirSync(join(publishDir, 'apps/www'), { recursive: true });
      writeFileSync(
        join(buildDir, 'apps/www/.output/server/index.mjs'),
        'export default {};'
      );
      writeFileSync(
        join(buildDir, 'apps/www/.output/public/.well-known/asset'),
        'fixture'
      );

      if (!pack?.run || !unpack?.run)
        throw new Error('Missing archive command');
      const outputs = join(root, 'outputs');
      execFileSync('bash', ['-e', '-c', pack.run], {
        cwd: buildDir,
        env: {
          ...process.env,
          DUXT_WWW: 'false',
          SITE: 'apps/www',
          RUNNER_TEMP: root,
          GITHUB_OUTPUT: outputs
        }
      });
      const digest = /^sha256=([a-f0-9]{64})$/m.exec(
        readFileSync(outputs, 'utf8')
      )?.[1];
      expect(digest).toBeDefined();
      const unpackWith = (sha: string) =>
        spawnSync('bash', ['-e', '-o', 'pipefail', '-c', unpack.run!], {
          cwd: join(publishDir, 'apps/www'),
          env: {
            ...process.env,
            ARCHIVE_DIR: root,
            ARCHIVE_SHA256: sha,
            GITHUB_OUTPUT: outputs
          },
          encoding: 'utf8'
        });
      const invalid = unpackWith('0'.repeat(64));
      expect(invalid.status).toBe(1);
      expect(invalid.stdout).toContain('duxt-output.tar.zst: FAILED');
      expect(unpackWith(digest!).status).toBe(0);

      expect(
        readFileSync(
          join(publishDir, 'apps/www/.output/server/index.mjs'),
          'utf8'
        )
      ).toBe('export default {};');
      expect(
        readFileSync(
          join(publishDir, 'apps/www/.output/public/.well-known/asset'),
          'utf8'
        )
      ).toBe('fixture');
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  });

  it('serializes publication without ever cancelling one in flight', () => {
    // An upload to Cloudflare that has started completes: a newer successful
    // build publishes AFTER it, never over it.
    const concurrency = publish().concurrency!;

    expect(concurrency.group).toBe('deploy-www-publish');
    expect(concurrency['cancel-in-progress']).toBe(false);
  });

  it('deploys each Worker with its own environment', () => {
    expect(publish().environment).toMatchObject({ name: 'docs' });
    expect(workflow.jobs['publish-demo']?.environment).toMatchObject({
      name: 'demo'
    });
  });

  it('publishes nothing unless the build it belongs to succeeded', () => {
    expect(publish().needs).toEqual(['resolve', 'build', 'publish-demo']);
    expect(workflow.jobs['publish-demo']?.needs).toBe('build-demo');
    const deployment = publish().steps.find((step) => step.id === 'publish');
    expect(deployment?.uses).toBe(
      './.duxt-integration/packages/duxt/actions/deploy'
    );
    expect(deployment?.with?.sha).toBe('${{ needs.resolve.outputs.sha }}');
    expect(deployment?.with?.['archive-sha256']).toBe(
      '${{ needs.build.outputs.archive-sha256 }}'
    );
  });

  it('lets www reach its cutover check after an unsuccessful demo deploy', () => {
    expect(publish().if?.trim()).toBe(
      "${{ !cancelled() && !inputs.measure && needs.build.result == 'success' }}"
    );
  });

  it('holds the whole deploy in one concurrency policy per job', () => {
    // A workflow-level group would serialize the RUNS, so a newer build could
    // not even start while an older publication is uploading — which is the
    // delay #46 is about.
    expect(workflow.concurrency).toBeUndefined();
  });
});

describe('deploy time limit', () => {
  it('stops a stuck build long before the runner gives up after six hours', () => {
    // Without a limit a prerender that stopped making progress ran for hours
    // and was cancelled by hand. The limit is well above a normal build, so
    // only a stuck one reaches it.
    for (const job of [split.jobs.render!, assembly()]) {
      expect(job['timeout-minutes']).toBeGreaterThanOrEqual(60);
      expect(job['timeout-minutes']).toBeLessThanOrEqual(120);
    }
  });

  it('stops a stuck upload as well', () => {
    expect(publish()['timeout-minutes']).toBeGreaterThan(0);
    expect(publish()['timeout-minutes']).toBeLessThanOrEqual(30);
  });
});

describe('deploy OG image cache', () => {
  it('keeps new images from a finished Nitro build when artifact validation fails', () => {
    const steps = assembly().steps;
    const restore = split.jobs.render?.steps.find(
      (step) =>
        step.uses?.startsWith('actions/cache/restore@') &&
        step.name === 'Restore rendered OG images'
    );
    const save = steps.find((step) => step.name === 'Save pruned OG images');

    expect(restore).toBeDefined();
    // The assembly renders no image. It restores the cache only for the
    // images behind pages that no shard carried.
    expect(
      steps
        .filter(
          (step) =>
            step.uses?.startsWith('actions/cache/restore@') &&
            step.with?.path === restore?.with?.path
        )
        .map((step) => step.if)
    ).toEqual([
      "env.DUXT_WWW == 'true' && needs.inventory.outputs.page-cache-key != ''"
    ]);
    expect(save?.if).toContain("steps.assemble.outcome == 'success'");
    expect(save?.with).toEqual({
      key: '${{ steps.og.outputs.key }}',
      path: '${{ steps.og.outputs.path }}'
    });
    expect(steps.indexOf(save!)).toBeGreaterThan(
      steps.findIndex((step) => step.id === 'assemble')
    );
  });
});

describe('deploy page cache', () => {
  const pages = '${{ runner.temp }}/duxt-pages';
  const receipt = `${pages}/.duxt-page-cache.json`;
  const generation =
    'duxt-pages-v1-${{ github.run_id }}-${{ github.run_attempt }}';
  const restores = (job: Job) =>
    job.steps.filter((step) => step.uses?.startsWith('actions/cache/restore@'));

  it('plans from the receipt of a generation without downloading its pages', () => {
    const steps = split.jobs.inventory!.steps;
    const found = steps.find((step) => step.id === 'pages');
    expect(found?.with).toEqual({
      path: pages,
      key: generation,
      'restore-keys': 'duxt-pages-v1-',
      'lookup-only': true
    });
    const selected = steps.find((step) => step.id === 'receipt');
    expect(selected?.if).toBe("steps.reuse.outputs.key != ''");
    expect(selected?.with).toEqual({
      path: receipt,
      key: 'receipt-${{ steps.reuse.outputs.key }}'
    });
    // Only a generation saved without a receipt is downloaded for it.
    expect(
      restores(split.jobs.inventory!)
        .filter(
          (step) => step.with?.path === pages && !step.with['lookup-only']
        )
        .map((step) => [step.if, step.with?.key])
    ).toEqual([
      [
        "steps.reuse.outputs.key != '' && steps.receipt.outputs.cache-hit != 'true'",
        '${{ steps.reuse.outputs.key }}'
      ]
    ]);
    expect(steps.find((step) => step.id === 'plan')?.env).toMatchObject({
      DUXT_PRERENDER_PAGE_CACHE:
        "${{ steps.reuse.outputs.key != '' && format('{0}/duxt-pages', runner.temp) || '' }}"
    });
  });

  it('gives the shards and the assembly the one generation the inventory selected', () => {
    const cache =
      "${{ steps.pages.outputs.cache-hit == 'true' && format('{0}/duxt-pages', runner.temp) || '' }}";
    for (const [job, command] of [
      [split.jobs.render!, 'duxt prerender render'],
      [assembly(), 'duxt prerender assemble']
    ] as const) {
      const restored = restores(job).filter(
        (step) => step.with?.path === pages
      );
      expect(restored.map((step) => [step.id, step.if, step.with])).toEqual([
        [
          'pages',
          "needs.inventory.outputs.page-cache-key != ''",
          { path: pages, key: '${{ needs.inventory.outputs.page-cache-key }}' }
        ]
      ]);
      const run = job.steps.findIndex((step) => step.run?.includes(command));
      expect(job.steps[run]?.env?.DUXT_PRERENDER_PAGE_CACHE).toBe(cache);
      // The restore overlaps the job's setup. Whatever reads the pages or
      // the outcome of the restore comes after the wait for it.
      const started = job.steps.indexOf(restored[0]!);
      const waited = job.steps.findIndex((step) => step.wait === 'pages');
      expect(restored[0]?.background).toBe(true);
      expect(started).toBeLessThan(
        job.steps.findIndex((step) =>
          step.uses?.startsWith('actions/checkout@')
        )
      );
      expect(waited).toBeGreaterThan(started);
      const readers = job.steps.flatMap((step, index) =>
        JSON.stringify(step).includes('duxt-pages') ||
        JSON.stringify(step).includes('steps.pages.')
          ? [index]
          : []
      );
      expect(readers.filter((index) => index !== started)).not.toEqual([]);
      for (const index of readers)
        if (index !== started) expect(index).toBeGreaterThan(waited);
    }
  });

  it('joins parallel transfers before their first reader and before reporting success', () => {
    const render = split.jobs.render!.steps;
    const build = assembly().steps;
    const overlaps = (
      steps: typeof render,
      id: string,
      during: number,
      before: number
    ) => {
      const start = steps.findIndex((step) => step.id === id);
      const wait = steps.findIndex((step) => step.wait === id);
      expect(steps[start]?.background).toBe(true);
      expect(start).toBeLessThan(during);
      expect(wait).toBeGreaterThan(during);
      expect(wait).toBeLessThan(before);
    };
    const checkout = (steps: typeof render) =>
      steps.findIndex((step) => step.uses?.startsWith('actions/checkout@'));
    const unpack = render.findIndex((step) => step.name === 'Unpack inventory');
    overlaps(render, 'plan', checkout(render), unpack);
    overlaps(
      render,
      'images',
      unpack,
      render.findIndex((step) => step.id === 'render')
    );
    overlaps(
      build,
      'archives',
      checkout(build),
      build.findIndex((step) => step.name === 'Unpack numbered shards')
    );
    overlaps(
      build,
      'save-pages',
      build.findIndex((step) => step.id === 'pack'),
      build.findIndex((step) => step.name === 'Report split prerender')
    );
  });

  it('fetches the inventory and the OG images of the assembly while other steps run', () => {
    const steps = assembly().steps;
    const readers = (id: string, marks: string[]) => {
      const started = steps.findIndex((step) => step.id === id);
      const waited = steps.findIndex((step) => step.wait === id);
      expect(steps[started]?.background).toBe(true);
      expect(waited).toBeGreaterThan(started);
      const reading = steps.flatMap((step, index) =>
        index !== started &&
        marks.some((mark) => JSON.stringify(step).includes(mark))
          ? [index]
          : []
      );
      expect(reading).not.toEqual([]);
      for (const index of reading) expect(index).toBeGreaterThan(waited);
      return { started, waited };
    };
    const plan = readers('plan', ['inventory.tar.zst', 'RUNNER_TEMP/plan']);
    const images = readers('images', ['og-image', 'steps.og.outputs.path']);
    expect(steps[plan.started]?.with).toEqual({
      name: '${{ needs.inventory.outputs.artifact }}',
      path: '${{ runner.temp }}'
    });
    // The download needs nothing of the checkout; the restore needs its key.
    expect(plan.started).toBeLessThan(
      steps.findIndex((step) => step.uses?.startsWith('actions/checkout@'))
    );
    expect(images.started).toBeGreaterThan(
      steps.findIndex((step) => step.id === 'og')
    );
    expect(images.started).toBeLessThan(plan.waited);
    expect(images.waited).toBeLessThan(
      steps.findIndex((step) => step.run?.includes('duxt prerender assemble'))
    );
  });

  it('saves a new generation, receipt first, in place of the one it restored', () => {
    const steps = assembly().steps;
    const stage = steps.findIndex((step) => step.id === 'cache');
    const saved = steps
      .filter((step) => step.uses?.startsWith('actions/cache/save@'))
      .filter((step) => String(step.with?.path).startsWith(pages));
    expect(saved.map((step) => [step.if, step.with])).toEqual([
      [
        "steps.cache.outcome == 'success'",
        { path: receipt, key: `receipt-${generation}` }
      ],
      ["steps.cache.outcome == 'success'", { path: pages, key: generation }]
    ]);
    expect(steps.indexOf(saved[0]!)).toBeGreaterThan(stage);
    expect(stage).toBeGreaterThan(
      steps.findIndex((step) => step.id === 'validate')
    );
    const run = steps[stage]!.run!;
    const aside = run.indexOf(
      'mv "$RUNNER_TEMP/duxt-pages" "$RUNNER_TEMP/duxt-pages-restored"'
    );
    expect(aside).toBeGreaterThanOrEqual(0);
    expect(run.indexOf('stage-page-cache.ts')).toBeGreaterThan(aside);
  });
});

describe('deploy source ref', () => {
  it('only selects the event commit or default-branch history before installing', () => {
    const inventory = split.jobs.inventory!.steps;
    const select = inventory.find(
      (step) => step.name === 'Select a trusted source commit'
    );
    if (!select?.run) throw new Error('Missing source selection command');
    for (const steps of [
      inventory,
      split.jobs.render!.steps,
      assembly().steps
    ]) {
      const checkout = steps.findIndex((step) =>
        step.uses?.startsWith('actions/checkout@')
      );
      expect(steps[checkout]?.with).toEqual({
        'fetch-depth': 0,
        'persist-credentials': false
      });
      expect(steps[checkout + 1]).toEqual(select);
      expect(
        steps.findIndex((step) => step.run?.includes('pnpm install'))
      ).toBeGreaterThan(checkout + 1);
    }
    const deploySelections = ['publish', 'publish-demo'].map((job) => {
      const steps = workflow.jobs[job]!.steps;
      const checkout = steps.findIndex((step) =>
        step.uses?.startsWith('actions/checkout@')
      );
      expect(steps[checkout]?.with?.ref).toBe(
        "${{ (inputs.measure || github.event_name == 'push') && github.sha || 'refs/heads/main' }}"
      );
      expect(steps[checkout]?.with?.['persist-credentials']).toBe(false);
      const selection = steps[checkout + 1];
      if (!selection?.run) throw new Error(`Missing ${job} source selection`);
      expect(steps[checkout + 2]?.uses).toMatch(/^pnpm\/action-setup@/);
      return selection.run;
    });

    const root = mkdtempSync(join(tmpdir(), 'deploy-source-'));
    const git = (...args: string[]) =>
      execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
    try {
      git('init', '-q', '-b', 'main');
      const commit = (message: string) => {
        git(
          '-c',
          'user.name=Fixture',
          '-c',
          'user.email=fixture@example.org',
          'commit',
          '-q',
          '--allow-empty',
          '--no-gpg-sign',
          '-m',
          message
        );
        return git('rev-parse', 'HEAD');
      };
      const main = commit('Default branch');
      git('update-ref', 'refs/remotes/origin/main', main);
      const event = commit('Event commit');
      const unrelated = commit('Other commit in the local object database');
      for (const command of [select.run, ...new Set(deploySelections)]) {
        git('checkout', '--quiet', '--detach', event);
        const selectSha = (sha: string) =>
          spawnSync('bash', ['-e', '-o', 'pipefail', '-c', command], {
            cwd: root,
            env: { ...process.env, BUILD_SHA: sha, DEFAULT_BRANCH: 'main' },
            encoding: 'utf8'
          });
        expect(selectSha('main').status).toBe(1);
        expect(selectSha(unrelated).status).toBe(1);
        expect(git('rev-parse', 'HEAD')).toBe(event);
        expect(selectSha(event).status).toBe(0);
        expect(selectSha(main).status).toBe(0);
        expect(git('rev-parse', 'HEAD')).toBe(main);
      }
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  });

  const ref = (github: RunContext, measure = false) => {
    expect(build().with?.sha).toBe('${{ needs.resolve.outputs.sha }}');
    const resolve = resolveDeploy().steps.find((step) => step.id === 'source')!;
    expect(resolve.env?.USE_SELECTED_SHA).toBe(
      "${{ inputs.measure || github.event_name == 'push' }}"
    );
    expect(resolve.run).toContain('git/ref/heads/main');
    return measure || github.event_name === 'push' ? github.sha : 'main';
  };

  it('builds the pushed commit for an automatic deploy', () => {
    expect(ref(push('aaa', '1'))).toBe('aaa');
  });

  it('ignores the ref a manual dispatch was started from', () => {
    // Otherwise `workflow_dispatch` on any branch is a way to put arbitrary
    // code into production, and the dropdown makes it a two-click one.
    expect(ref(dispatch('7'))).toBe('main');
  });

  it('rebuilds main for a published release rather than its tag', () => {
    // The release build exists to refresh `latest` once the tag is there. It
    // must not also roll production back to the tag when main has moved on.
    expect(ref(release('9'))).toBe('main');
  });
  it('uses the selected ref only for the build-only measurement', () => {
    expect(ref(dispatch('7'), true)).toBe('ccc');
    expect(publish().if).toContain('!inputs.measure');
    expect(workflow.jobs['build-demo']?.if).toContain('!inputs.measure');
    expect(split.jobs.baseline).toBeUndefined();
    expect(split.jobs.compare).toBeUndefined();
    expect(build().with?.parts).toBeUndefined();
    expect(split.on.workflow_call).toMatchObject({
      inputs: { parts: { type: 'string', default: 'auto' } }
    });
  });
  it('reserves the wider automatic plan for releases and fresh measurements', () => {
    expect(resolveDeploy().outputs?.['release-sizing']).toBe(
      "${{ github.event_name == 'release' || inputs.measure && inputs.fresh }}"
    );
    expect(build().with?.['render-workers']).toBe('2');
  });
  it('uses the current attempt even when a rerun keeps the release output', () => {
    function sizes(release: string, attempt: string) {
      return ['max-parts', 'minutes-per-shard', 'pages-per-shard'].map(
        (key) => {
          const expression = String(build().with?.[key]);
          const match =
            /^\$\{\{ needs\.resolve\.outputs\.release-sizing == '(\w+)' && github\.run_attempt == '(\d+)' && '(\d+)' \|\| '(\d*)' \}\}$/.exec(
              expression
            );
          if (!match)
            throw new Error(`Unknown shard sizing rule: ${expression}`);
          const [, requested, first, wide, ordinary] = match;
          return release === requested && attempt === first ? wide : ordinary;
        }
      );
    }
    expect(sizes('true', '1')).toEqual(['24', '4', '1050']);
    expect(sizes('false', '1')).toEqual(['12', '', '']);
    expect(sizes('true', '2')).toEqual(['12', '', '']);
  });
});

describe('post-publish Content warm-up', () => {
  it.each([
    {
      elapsed: 0,
      node: 'exit 1',
      warning: 'Content warm-up failed',
      started: true
    },
    {
      elapsed: 28 * 60 + 59,
      node: 'exec sleep 30',
      warning: 'Content warm-up timed out',
      started: true
    },
    {
      elapsed: 29 * 60,
      node: 'exit 1',
      warning: 'Content warm-up skipped',
      started: false
    }
  ])('reports warm-up after $elapsed seconds of publication', (scenario) => {
    const steps = publish().steps;
    const warmup = steps.find((step) => step.id === 'warmup');
    if (!warmup?.run) throw new Error('Missing warm-up command');
    expect(warmup.env).toEqual({
      PUBLISH_STARTED_MS: '${{ steps.publish-start.outputs.ms }}',
      PUBLISH_TIMEOUT_MINUTES: publish()['timeout-minutes']
    });
    const summary = steps.find((step) =>
      step.run?.includes('scripts/deploy-summary.ts')
    );
    expect(steps.indexOf(summary!)).toBeGreaterThan(steps.indexOf(warmup));

    const root = mkdtempSync(join(tmpdir(), 'deploy-warmup-'));
    const output = join(root, 'output');
    const invoked = join(root, 'invoked');
    const now = 1_800_000;
    try {
      writeFileSync(join(root, 'date'), `#!/bin/sh\necho ${now}\n`, {
        mode: 0o755
      });
      writeFileSync(
        join(root, 'node'),
        `#!/bin/sh\ntouch "$INVOKED"\n${scenario.node}\n`,
        { mode: 0o755 }
      );
      const result = spawnSync(
        'bash',
        ['-e', '-o', 'pipefail', '-c', warmup.run],
        {
          encoding: 'utf8',
          timeout: 5000,
          env: {
            ...process.env,
            PATH: `${root}:${process.env.PATH}`,
            GITHUB_OUTPUT: output,
            INVOKED: invoked,
            PUBLISH_STARTED_MS: String(now - scenario.elapsed * 1000),
            PUBLISH_TIMEOUT_MINUTES: String(publish()['timeout-minutes'])
          }
        }
      );
      expect(result.error).toBeUndefined();
      expect(result.status).toBe(0);
      expect(result.stdout).toContain(`::warning::${scenario.warning}`);
      expect(existsSync(invoked)).toBe(scenario.started);
      expect(readFileSync(output, 'utf8')).toMatch(/^ms=\d+\n$/);
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  });
});

describe('deploy freshness report', () => {
  const summaryStep = () => {
    const step = publish().steps.find((s) =>
      s.run?.includes('scripts/deploy-summary.ts')
    );
    if (!step) throw new Error('No job writes the deployment summary');
    return step;
  };

  it('carries the built commit own date across the job boundary', () => {
    // The publish job checks out `main` and downloads an artefact; it has no
    // way of knowing how old the commit inside that artefact is unless the
    // build job hands the date over. Without this the row reads `unknown` on
    // every deploy, silently, which is worse than no row at all.
    expect(split.jobs.inventory?.outputs?.['committed-at']).toContain(
      'steps.source.outputs.committed-at'
    );
  });

  it('hands that date to the summary it renders', () => {
    expect(Object.values(summaryStep().env ?? {})).toContain(
      '${{ needs.build.outputs.committed-at }}'
    );
  });

  it('never lets the report fail a deploy that already reached Cloudflare', () => {
    // Reported, not gated. The upload has happened by the time this step runs.
    expect(summaryStep().run).not.toContain('exit 1');
  });
});
