import {
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { setupSplitPrerender } from '../build/prerender/build';
import {
  awaitShardSet,
  planId,
  verifyShardSet,
  writeJson,
  type PrerenderPlan
} from '../build/prerender/plan';

const plan: PrerenderPlan = {
  version: 1,
  buildId: '1'.repeat(64),
  clientAssets: '2'.repeat(64),
  parts: 1,
  preset: 'static',
  routes: [{ path: '/', owner: 1 }]
};

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { force: true, recursive: true });
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'duxt-wait-'));
  roots.push(root);
  const incoming = join(root, 'incoming');
  const shards = join(root, 'shards');
  mkdirSync(join(incoming, '1'), { recursive: true });
  const receipt = join(incoming, '1', 'part.json');
  writeJson(receipt, {
    version: 1,
    part: 1,
    plan: planId(plan),
    clientAssets: plan.clientAssets,
    routes: []
  });
  return { incoming, shards, receipt };
}

it('only waits when asked and accepts an atomic handover', async () => {
  const { incoming, shards } = fixture();
  expect(() => verifyShardSet(plan, shards)).toThrow('Missing shard directory');
  const ready = awaitShardSet(plan, shards, 5);
  renameSync(incoming, shards);
  await ready;
  await awaitShardSet(plan, shards, 5);
});

it('stops at the deadline if no producer finishes', async () => {
  await expect(awaitShardSet(plan, fixture().shards, 0.01)).rejects.toThrow(
    'Timed out'
  );
});

it('rejects a complete directory first observed after the deadline', async () => {
  const { incoming, shards } = fixture();
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
  try {
    const ready = awaitShardSet(plan, shards, 0.01);
    clock.mockReturnValue(11);
    renameSync(incoming, shards);
    await expect(ready).rejects.toThrow('Timed out');
  } finally {
    clock.mockRestore();
  }
});

it.each([true, false])(
  'only reads staged Worker transforms from shards already present (waiting %s)',
  async (waiting) => {
    const { incoming, shards } = fixture();
    const hooks = new Map<string, (...args: unknown[]) => unknown>();
    const register = (name: string, handler: (...args: unknown[]) => unknown) =>
      hooks.set(name, handler);
    const exchange = Symbol.for('duxt.workerTransformExchange');
    const nitro = {
      options: { output: { publicDir: join(incoming, 'out') } },
      hooks: { afterEach() {}, beforeEach() {}, hook: register },
      [exchange]: undefined as { inputs?: string[] } | undefined
    };
    setupSplitPrerender(
      { hook: register } as unknown as Parameters<
        typeof setupSplitPrerender
      >[0],
      {
        operation: 'assemble',
        plan: join(incoming, 'plan'),
        output: join(incoming, 'out'),
        shards: waiting ? shards : incoming,
        ...(waiting && { waitForShards: 0.01 })
      },
      { ...plan, preset: 'cloudflare-module' },
      join(incoming, 'result'),
      incoming,
      new Error('test')
    );
    hooks.get('nitro:init')!(nitro);
    if (!waiting) {
      expect(nitro[exchange]?.inputs).toEqual([
        join(incoming, '1/worker-transforms.json')
      ]);
      return;
    }
    expect(nitro[exchange]?.inputs).toBeUndefined();
    hooks.get('prerender:init')!({ hooks: { hook: register } });
    await expect(hooks.get('compiled')!()).rejects.toThrow('Timed out waiting');
  }
);

it('refuses partial, corrupt, stale and linked directories immediately', async () => {
  const { incoming, shards, receipt } = fixture();
  symlinkSync(incoming, shards, 'dir');
  await expect(awaitShardSet(plan, shards, 30)).rejects.toThrow(
    'Missing shard directory'
  );
  await expect(
    awaitShardSet({ ...plan, buildId: '3'.repeat(64) }, incoming, 30)
  ).rejects.toThrow('different split build');
  writeFileSync(receipt, '{');
  await expect(awaitShardSet(plan, incoming, 30)).rejects.toThrow(
    'Cannot read split prerender data'
  );
  rmSync(join(incoming, '1'), { recursive: true });
  await expect(awaitShardSet(plan, incoming, 30)).rejects.toThrow(
    'Expected 1 shard'
  );
});
