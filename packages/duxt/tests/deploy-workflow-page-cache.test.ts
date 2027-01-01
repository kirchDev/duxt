import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { PrerenderPlan } from '../build/prerender/plan';
import {
  samplePageCache,
  writePageCacheReceipt
} from '../build/prerender/page-cache';

interface Job {
  outputs?: Record<string, string>;
  steps?: {
    id?: string;
    if?: string;
    run?: string;
    uses?: string;
    env?: Record<string, string>;
    with?: Record<string, unknown>;
  }[];
}

const { jobs } = parse(
  readFileSync(
    fileURLToPath(
      new URL('../../../.github/workflows/duxt-build.yml', import.meta.url)
    ),
    'utf8'
  ),
  { merge: true }
) as { jobs: Record<string, Job> };

const roots: string[] = [];
afterEach(() =>
  roots
    .splice(0)
    .forEach((root) => rmSync(root, { recursive: true, force: true }))
);

const digest = (character: string) => character.repeat(64);

/** The plan an inventory writes for two pages of a site, one generation later. */
function plan(changes: Partial<PrerenderPlan> & { inputs?: string[] } = {}) {
  const { inputs = [digest('a'), digest('b')], ...overrides } = changes;
  return {
    version: 1,
    buildId: digest('1'),
    inputsId: digest('2'),
    clientAssets: digest('3'),
    preset: 'cloudflare-module',
    parts: 2,
    routes: ['/one', '/two'].map((path, index) => ({
      path,
      owner: index + 1,
      group: 'docs/en',
      input: inputs[index]!
    })),
    ...overrides
  } satisfies PrerenderPlan;
}

/** What the inventory step hands on, given the plan its command leaves behind. */
function outputs(planned: PrerenderPlan) {
  const root = mkdtempSync(join(tmpdir(), 'duxt-workflow-page-cache-'));
  roots.push(root);
  // The generation of an earlier build, and this inventory's look at it.
  const generation = plan();
  writePageCacheReceipt(
    root,
    generation,
    generation.routes.map(({ path }) => ({
      route: path,
      fileName: `${path.slice(1)}/index.html`,
      hash: digest('f'),
      contentType: 'text/html',
      assets: []
    }))
  );
  samplePageCache(planned, root, 'seed');
  writeFileSync(join(root, 'planned.json'), JSON.stringify(planned));
  for (const [command, script] of [
    [
      'pnpm',
      'mkdir -p "$RUNNER_TEMP/plan"; cp "$RUNNER_TEMP/planned.json" "$RUNNER_TEMP/plan/plan.json"'
    ],
    ['tar', ':']
  ] as const) {
    writeFileSync(join(root, command), `#!/bin/sh\n${script}\n`);
    chmodSync(join(root, command), 0o755);
  }
  const output = join(root, 'output');
  writeFileSync(output, '');
  const step = jobs.inventory!.steps!.find(({ id }) => id === 'plan')!;
  execFileSync('bash', ['-e', '-o', 'pipefail', '-c', step.run!], {
    env: {
      ...process.env,
      PATH: `${root}${delimiter}${process.env.PATH}`,
      RUNNER_TEMP: root,
      GITHUB_OUTPUT: output,
      PAGE_CACHE_GENERATION: 'duxt-pages-v1-7-1',
      DUXT_PRERENDER_RENDER_HISTORY: join(root, 'absent.json'),
      PARTS: 'auto',
      MINUTES_PER_SHARD: '',
      PAGES_PER_SHARD: '',
      MAX_PARTS: ''
    }
  });
  return Object.fromEntries(
    readFileSync(output, 'utf8')
      .trim()
      .split('\n')
      .map((line) => line.split(/=(.*)/s).slice(0, 2))
  ) as Record<string, string>;
}

describe('the page cache the inventory hands on', () => {
  it('is the generation it planned from while a page comes out of it', () => {
    expect(outputs(plan())).toMatchObject({
      matrix: '[1,2]',
      'page-cache-key': 'duxt-pages-v1-7-1'
    });
  });

  it('is the same one while a page is only compared with it', () => {
    // One page a group is rendered again, and here it is the only one left.
    const planned = plan({ inputs: [digest('a'), digest('c')] });
    const handed = outputs(planned);

    expect(planned.routes.map(({ reuse }) => reuse)).toEqual([false, false]);
    expect(handed['page-cache-key']).toBe('duxt-pages-v1-7-1');
  });

  it.each([
    ['another build', { buildId: digest('9') }],
    ['other client assets', { clientAssets: digest('9') }],
    ['no page of this one', { inputs: [digest('c'), digest('d')] }]
  ])('is none where the generation is of %s', (_case, changes) => {
    const handed = outputs(plan(changes));

    expect(handed.matrix).toBe('[1,2]');
    expect(handed).not.toHaveProperty('page-cache-key');
  });

  it('decides what the shards and the assembly download', () => {
    const { inventory, ...others } = jobs;
    expect(inventory!.outputs).toMatchObject({
      'page-cache-key': '${{ steps.plan.outputs.page-cache-key }}'
    });
    expect(
      inventory!.steps!.find(({ id }) => id === 'plan')!.env
    ).toMatchObject({
      PAGE_CACHE_GENERATION: '${{ steps.reuse.outputs.key }}'
    });
    for (const [job, step] of [
      ['render', 'pages'],
      ['build', 'pages'],
      ['build', 'images']
    ] as const)
      expect(others[job]!.steps!.find(({ id }) => id === step)!.if).toContain(
        "needs.inventory.outputs.page-cache-key != ''"
      );
    // The report still names a generation that had nothing for this build.
    const report = others.build!.steps!.find(({ run }) =>
      run?.includes('split-deploy-report.ts')
    )!;
    expect(inventory!.outputs!['page-cache-generation']).toBe(
      '${{ steps.reuse.outputs.key }}'
    );
    expect(report.env!.PAGE_CACHE_KEY).toBe(
      '${{ needs.inventory.outputs.page-cache-generation }}'
    );
  });
});
