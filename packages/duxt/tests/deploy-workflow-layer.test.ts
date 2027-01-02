import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir, uptime } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

type Variables = Record<string, string | undefined>;

interface Step {
  id?: string;
  run?: string;
  env?: Variables;
  with?: { key?: string; 'restore-keys'?: string };
}

const { on, env, defaults, jobs } = parse(
  readFileSync(
    fileURLToPath(
      new URL('../../../.github/workflows/duxt-build.yml', import.meta.url)
    ),
    'utf8'
  ),
  { merge: true }
) as {
  on: { workflow_call: { inputs: Record<string, { default?: string }> } };
  env: Variables;
  defaults?: { run?: { shell?: string } };
  jobs: Record<
    'inventory' | 'render' | 'build' | 'overlap',
    { env?: Variables; steps: Step[] }
  >;
};

let root: string;
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'duxt-workflow-layer-')));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/**
 * These variables with the inputs of a caller filled in. Any other expression
 * stands for its value: where two are the same, so is what they come to.
 */
const given = (variables: Variables = {}, inputs: Variables) =>
  Object.fromEntries(
    Object.entries(variables).map(([name, value]) => [
      name,
      String(value).replace(
        /^\$\{\{ inputs\.([\w-]+) \}\}$/,
        (expression, input: string) =>
          inputs[input] ?? on.workflow_call.inputs[input]?.default ?? expression
      )
    ])
  );

function run(step: Step, variables: Variables) {
  // GitHub adds `pipefail` only for a workflow that names this shell itself.
  const options = defaults?.run?.shell === 'bash' ? '-eo pipefail' : '-e';
  return spawnSync('bash', [...options.split(' '), '-c', step.run!], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...variables,
      NODE_OPTIONS: '',
      PATH: `${root}${delimiter}${process.env.PATH}`,
      RUNNER_TEMP: root,
      GITHUB_OUTPUT: join(root, 'output')
    }
  });
}

const stepWith = (job: keyof typeof jobs, script: string) =>
  jobs[job].steps.find(({ run = '' }) => run.includes(script))!;

/** Runs the step that starts `duxt prerender`, a command that ends like this. */
function start(job: keyof typeof jobs, inputs: Variables = {}, end = 'exit 1') {
  const step = stepWith(job, 'pnpm exec duxt prerender');
  // Ends the script once it has noted what it was started with.
  writeFileSync(
    join(root, 'pnpm'),
    `#!/bin/sh\nenv > "$RUNNER_TEMP/seen"\n${end}\n`,
    { mode: 0o755 }
  );
  mkdirSync(join(root, 'plan'), { recursive: true });
  writeFileSync(join(root, 'plan/plan.json'), '{"parts":1}');
  rmSync(join(root, 'seen'), { force: true });
  if (job === 'overlap') {
    mkdirSync(join(root, 'scripts'), { recursive: true });
    symlinkSync(
      fileURLToPath(
        new URL(
          '../../../apps/www/scripts/prepare-assembly.ts',
          import.meta.url
        )
      ),
      join(root, 'scripts/prepare-assembly.ts')
    );
  }
  return run(step, {
    ...given({ ...env, ...jobs[job].env, ...step.env }, inputs),
    GITHUB_JOB: job
  });
}

/** The environment in which a job of the workflow starts `duxt prerender`. */
function commandIn(job: keyof typeof jobs, inputs?: Variables) {
  start(job, inputs);
  return Object.fromEntries(
    readFileSync(join(root, 'seen'), 'utf8')
      .trim()
      .split('\n')
      .map((line) => line.split(/=(.*)/s).slice(0, 2))
  ) as Variables;
}

/**
 * The variables that are part of the build to 0.26.0, the oldest layer the
 * workflow builds with. The ones it leaves out are those of its
 * `build/prerender/inputs.ts`, and later releases up to 0.32.0 keep that list.
 */
const inputsOfBuild = (variables: Variables) =>
  Object.fromEntries(
    Object.entries(variables).filter(
      ([name]) =>
        /^(?:NUXT|NITRO|DUXT)_/.test(name) &&
        !/^DUXT_(?:NUXT_OWNER_|PRERENDER_PAGE_CACHE)/.test(name) &&
        ![
          'DUXT_DEPLOY_OG_WITNESS',
          'DUXT_PRERENDER_CONTENT_CACHE',
          'DUXT_PRERENDER_RENDER_HISTORY',
          'NUXT_TELEMETRY_DISABLED'
        ].includes(name)
    )
  );

/**
 * A caller updates the workflow and the layer of its site apart. What a newer
 * workflow sets, an older layer does not know: it compares the variables of
 * every job with those of the inventory and refuses what differs.
 */
describe('the build workflow and the layer of a site', () => {
  it.runIf(process.platform === 'linux')(
    'records the shared assembly budget independently of the wall clock',
    () => {
      const started = uptime();
      const step = jobs.overlap.steps.find(({ id }) => id === 'start')!;
      const result = run(step, {});
      expect(result.status, result.stderr).toBe(0);
      const output = readFileSync(join(root, 'output'), 'utf8');
      expect(output).toMatch(/^ms=\d{13}$/m);
      const sinceBoot = Number(/^uptime=([\d.]+)$/m.exec(output)?.[1]);
      expect(sinceBoot).toBeGreaterThanOrEqual(started - 0.02);
      expect(sinceBoot).toBeLessThanOrEqual(uptime() + 0.02);
    }
  );

  it.each(['render', 'build', 'overlap'] as const)(
    'agree that the %s job belongs to the inventory',
    (job) => {
      const inventory = inputsOfBuild(commandIn('inventory'));
      expect(inventory).toHaveProperty('NITRO_PRESET');
      expect(inputsOfBuild(commandIn(job))).toEqual(inventory);

      // No other step prepares a difference either.
      for (const step of jobs[job].steps) {
        expect(inventory).toMatchObject(inputsOfBuild(given(step.env, {})));
        if (step.run?.includes('GITHUB_ENV'))
          expect(jobs.inventory.steps).toContainEqual(step);
      }
    }
  );

  it.each([
    ['none by default', {}, undefined],
    ['none for an empty number', { 'render-workers': '' }, undefined],
    ['none for one', { 'render-workers': '1' }, undefined],
    ['three for three', { 'render-workers': '3' }, '3']
  ])('leave the threads of a shard to the caller: %s', (_case, inputs, set) => {
    expect(commandIn('render', inputs).DUXT_PRERENDER_WORKERS).toBe(set);
    for (const job of ['inventory', 'build', 'overlap'] as const)
      expect(commandIn(job, inputs)).not.toHaveProperty(
        'DUXT_PRERENDER_WORKERS'
      );
  });

  const check = stepWith('inventory', "import.meta.resolve('@kirchdev/duxt')");

  it('keep the threads of a shard out of every cache key', () => {
    // A build reuses what one with another number left: pages, images, times.
    const shard = stepWith('render', 'pnpm exec duxt prerender');
    const others = JSON.stringify({ env, jobs }, (_key, value: unknown) =>
      value === check || value === shard ? undefined : value
    );
    expect(others).not.toMatch(/render-workers|RENDER_WORKERS/);

    // Neither do the two steps that know the number hand it on.
    expect(check).not.toHaveProperty('id');
    const keys = Object.values(jobs)
      .flatMap(({ steps }) => steps)
      .flatMap(({ with: { key, 'restore-keys': prefixes } = {} }) =>
        [key, prefixes].filter((value) => value !== undefined)
      );
    expect(keys).toContain('duxt-pages-v1-');
    for (const key of keys) expect(key).not.toContain(`steps.${shard.id}.`);
  });

  /** Checks the layer at this path, as it is where the site installs it. */
  function checked(layer: string, workers?: string) {
    const installed = join(root, 'node_modules/@kirchdev/duxt');
    mkdirSync(dirname(installed), { recursive: true });
    rmSync(installed, { force: true });
    symlinkSync(layer, installed);
    return run(check, {
      ...given(check.env, { 'render-workers': workers }),
      DUXT_REPOSITORY: 'kirchDev/duxt',
      GITHUB_WORKSPACE: root
    });
  }

  it.each([
    ['0.26.0', 'store/duxt'],
    ['0.32.0', 'store/duxt'],
    // duxt's own site, built from a commit before the threads.
    ['0.31.0', 'packages/duxt']
  ])(
    'stop before the inventory where %s in %s is asked for threads',
    (version, path) => {
      const layer = join(root, path);
      mkdirSync(join(layer, 'build/cli'), { recursive: true });
      writeFileSync(join(layer, 'build/cli/prerender.ts'), '');
      writeFileSync(join(layer, 'nuxt.config.ts'), '');
      writeFileSync(
        join(layer, 'package.json'),
        JSON.stringify({ version, exports: './nuxt.config.ts' })
      );

      for (const one of [undefined, '', '1'])
        expect(checked(layer, one)).toMatchObject({ status: 0, stderr: '' });
      const { status, stderr } = checked(layer, '3');
      expect(status).toBe(1);
      expect(stderr).toContain(
        `@kirchdev/duxt ${version} renders a shard on one thread only.`
      );
    }
  );

  // Its output goes through `tee`, which ends well whatever it was given.
  it('stop at a shard whose command was killed', () => {
    expect(start('render', {}, 'kill -KILL $$').status).toBe(137);
  });

  it('start the threads of this layer', () => {
    const layer = fileURLToPath(new URL('..', import.meta.url));

    expect(checked(layer, '3')).toMatchObject({ status: 0, stderr: '' });
  });
});
