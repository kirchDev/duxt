import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { planShards, readRenderHistory } from '../build/prerender/plan';

const { jobs, env } = parse(
  readFileSync(
    fileURLToPath(
      new URL('../../../.github/workflows/duxt-build.yml', import.meta.url)
    ),
    'utf8'
  ),
  { merge: true }
) as {
  env: { NODE_OPTIONS: string };
  jobs: Record<
    string,
    { steps?: { id?: string; name?: string; run?: string }[] }
  >;
};

const roots: string[] = [];
afterEach(() =>
  roots
    .splice(0)
    .forEach((root) => rmSync(root, { recursive: true, force: true }))
);

/** A command of that name, ahead of the system's on the step's PATH. */
function standIn(root: string, name: string, script: string) {
  writeFileSync(join(root, name), `#!/bin/sh\n${script}\n`);
  chmodSync(join(root, name), 0o755);
}

it.each([
  ['kirchDev/duxt', 'apps/www', '--max-old-space-size-percentage=70'],
  ['kirchDev/duxt', 'apps/demo', '--max-old-space-size=8192'],
  ['someone/docs', 'apps/www', '--max-old-space-size=8192']
])('sizes the heap for %s, %s', (repository, site, expected) => {
  // Actions' `==`, `&&` and `||` mean the same in JavaScript here.
  const expression = /^\$\{\{ (.+) \}\}$/.exec(env.NODE_OPTIONS)![1]!;
  const options = runInNewContext(expression, {
    github: { repository },
    inputs: { site }
  });

  expect(options).toBe(expected);
});

it('leaves the heap to the workflow in every step', () => {
  for (const { steps = [] } of Object.values(jobs))
    for (const { run = '' } of steps) expect(run).not.toMatch(/NODE_OPTIONS=/);
});

it('times the site checks on a clock that cannot be set back', () => {
  const validate = Object.values(jobs)
    .flatMap(({ steps = [] }) => steps)
    .find(({ id }) => id === 'validate')!;
  const root = mkdtempSync(join(tmpdir(), 'duxt-workflow-timing-'));
  roots.push(root);
  standIn(root, 'pnpm', 'sleep 0.2');
  // A wall clock that is set back all the time: each reading is earlier than
  // the one before it.
  standIn(
    root,
    'date',
    `awk '{ printf "%d\\n", 2000000000000 - $1 * 2000 }' /proc/uptime`
  );
  const output = join(root, 'output');
  writeFileSync(output, '');
  writeFileSync(join(root, 'step.sh'), validate.run!);
  execFileSync('bash', ['-e', join(root, 'step.sh')], {
    env: {
      ...process.env,
      PATH: `${root}${delimiter}${process.env.PATH}`,
      GITHUB_OUTPUT: output
    }
  });

  const timings = Object.fromEntries(
    readFileSync(output, 'utf8')
      .trim()
      .split('\n')
      .map((line) => line.split('='))
  );
  expect(Object.keys(timings).sort()).toEqual([
    'links-ms',
    'routes-ms',
    'seo-ms'
  ]);
  for (const [check, ms] of Object.entries(timings)) {
    expect(ms, check).toMatch(/^\d+$/);
    expect(Number(ms), check).toBeGreaterThanOrEqual(150);
  }
});

describe('the page times for the next plan', () => {
  const preset = 'cloudflare-module';
  type Page = { route: string; renderMs?: number; cache?: 'hit' | 'sample' };

  /** What the assembly records from its shards, as the next inventory reads it. */
  function recorded(
    shards: { buildMs?: number; routes: Page[] }[],
    previous?: [string, number][]
  ) {
    const collect = jobs.build!.steps!.find(
      ({ name }) => name === 'Collect successful route timings'
    )!;
    const root = mkdtempSync(join(tmpdir(), 'duxt-workflow-times-'));
    roots.push(root);
    mkdirSync(join(root, 'plan'));
    writeFileSync(join(root, 'plan/plan.json'), JSON.stringify({ preset }));
    if (previous)
      writeFileSync(
        join(root, 'plan/render-history.json'),
        JSON.stringify({ preset, routes: previous })
      );
    for (const [index, shard] of shards.entries()) {
      const directory = join(root, 'shards', String(index + 1));
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, 'part.json'), JSON.stringify(shard));
    }
    execFileSync('bash', ['-e', '-o', 'pipefail', '-c', collect.run!], {
      env: { ...process.env, RUNNER_TEMP: root }
    });
    return readRenderHistory(join(root, 'render-history.json'), preset);
  }

  const pages = (renderMs: number, ...routes: string[]) =>
    routes.map((route) => ({ route, renderMs }));

  it('do not carry the speed of the runner that took them', () => {
    // Four pages of the same cost. The second runner needs three times as long
    // as the first one, for its build as well as for its pages.
    const history = recorded([
      { buildMs: 10_000, routes: pages(50, '/a', '/b') },
      { buildMs: 30_000, routes: pages(150, '/c', '/d') }
    ]);

    expect(
      planShards(
        ['/a', '/b', '/c', '/d'],
        { parts: 2 },
        history,
        new Set()
      ).routes.map(({ owner }) => owner)
    ).toEqual([1, 1, 2, 2]);
    expect(Object.fromEntries(history)).toEqual({
      '/a': 100,
      '/b': 100,
      '/c': 100,
      '/d': 100
    });
  });

  it('keep what one shard says about its own pages', () => {
    const history = recorded([
      {
        buildMs: 30_000,
        routes: [
          ...pages(40, '/cheap'),
          ...pages(400, '/costly'),
          // A cost of nothing would make the next inventory drop the record.
          ...pages(1, '/least')
        ]
      },
      { buildMs: 3_000, routes: pages(10, '/other') },
      { buildMs: 3_000, routes: pages(10, '/another') }
    ]);

    expect(history.get('/costly')! / history.get('/cheap')!).toBe(10);
    expect(history.get('/least')).toBe(1);
  });

  // A site pins this workflow and its duxt version separately, so the shards
  // can come from a version that does not write the build time.
  it.each([
    ['one shard does not know', 10_000],
    ['no shard knows', undefined]
  ])('stay as they are where %s its build time', (_, buildMs) => {
    const history = recorded([
      { buildMs, routes: pages(50, '/a') },
      { routes: pages(150, '/b') }
    ]);

    expect(Object.fromEntries(history)).toEqual({ '/a': 50, '/b': 150 });
  });

  it('keep the last time of a page that came from the page cache', () => {
    const history = recorded(
      [
        {
          buildMs: 10_000,
          routes: [
            { route: '/reused', renderMs: 1, cache: 'hit' },
            { route: '/sample', renderMs: 60, cache: 'sample' },
            { route: '/asset.txt' }
          ]
        }
      ],
      [
        ['/reused', 80],
        ['/sample', 70]
      ]
    );

    expect(Object.fromEntries(history)).toEqual({
      '/reused': 80,
      '/sample': 60
    });
  });
});
