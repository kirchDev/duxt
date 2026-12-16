import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Nuxt } from '@nuxt/schema';
import type { DuxtPrerenderCommand } from '../build/cli/cli';
import { setupSplitPrerender } from '../build/prerender/build';
import { captureClient, restoreClient } from '../build/prerender/inputs';
import type { PrerenderPlan } from '../build/prerender/plan';

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true });
});

function write(path: string, content: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

/** A build directory as the bundler leaves it, and the Nuxt that owns it. */
function bundled(label: string) {
  const root = mkdtempSync(join(tmpdir(), 'duxt-bundle-'));
  roots.push(root);
  const buildDir = join(root, '.nuxt');
  write(join(buildDir, 'dist/client/_nuxt/entry.js'), `client of ${label}`);
  write(join(buildDir, 'dist/server/server.mjs'), `server of ${label}`);
  write(join(buildDir, 'dist/server/_nuxt/page.mjs'), `page of ${label}`);
  write(join(buildDir, 'dist/server/client.manifest.mjs'), 'export default {}');
  write(
    join(buildDir, 'dist/server/client.precomputed.mjs'),
    'export default {}'
  );
  const hooks = new Map<string, (() => unknown)[]>();
  const nuxt = {
    options: { buildDir, builder: '@nuxt/vite-builder' },
    buildOutputs: {},
    hooks: { beforeEach() {}, hookOnce() {} },
    hook: (name: string, handler: () => unknown) =>
      hooks.set(name, [...(hooks.get(name) ?? []), handler])
  } as unknown as Nuxt;
  return { root, buildDir, nuxt };
}

const planOf = (clientAssets: string): PrerenderPlan => ({
  version: 1,
  buildId: 'a'.repeat(64),
  clientAssets,
  parts: 1,
  preset: 'cloudflare-module',
  routes: []
});

async function inventory(server = true) {
  const { root, nuxt } = bundled('the inventory');
  const snapshot = join(root, 'plan');
  mkdirSync(snapshot);
  return {
    snapshot,
    clientAssets: await captureClient(nuxt, snapshot, server)
  };
}

function split(
  command: (plan: string, root: string) => DuxtPrerenderCommand,
  snapshot: string,
  clientAssets: string
) {
  const site = bundled('this build');
  setupSplitPrerender(
    site.nuxt,
    command(snapshot, site.root),
    planOf(clientAssets),
    join(site.root, 'result'),
    site.root,
    new Error('stopped')
  );
  return site;
}

describe('the bundle of a split build', () => {
  it('reaches the assembly from the inventory in place of one of its own', async () => {
    const { snapshot, clientAssets } = await inventory();
    const { nuxt, buildDir } = split(
      (plan, root) => ({
        operation: 'assemble',
        plan,
        shards: join(root, 'shards'),
        output: join(root, 'output')
      }),
      snapshot,
      clientAssets
    );
    const builder = nuxt.options.builder as unknown as {
      bundle(nuxt: Nuxt): Promise<void>;
    };
    expect(typeof builder).toBe('object');
    await builder.bundle(nuxt);
    const read = (path: string) =>
      readFileSync(join(buildDir, 'dist', path), 'utf8');
    expect(read('client/_nuxt/entry.js')).toBe('client of the inventory');
    expect(read('server/server.mjs')).toBe('server of the inventory');
    expect(read('server/_nuxt/page.mjs')).toBe('page of the inventory');
    expect(existsSync(join(buildDir, 'dist/server/client.manifest.mjs'))).toBe(
      true
    );
  });

  it('is built by a shard, and by an assembly whose inventory kept none', async () => {
    const { snapshot, clientAssets } = await inventory();
    const shard = split(
      (plan, root) => ({
        operation: 'render',
        plan,
        part: 1,
        parts: 1,
        output: join(root, 'part')
      }),
      snapshot,
      clientAssets
    );
    expect(shard.nuxt.options.builder).toBe('@nuxt/vite-builder');

    const without = await inventory(false);
    expect(existsSync(join(without.snapshot, 'server'))).toBe(false);
    const assembly = split(
      (plan, root) => ({
        operation: 'assemble',
        plan,
        shards: join(root, 'shards'),
        output: join(root, 'output')
      }),
      without.snapshot,
      without.clientAssets
    );
    expect(assembly.nuxt.options.builder).toBe('@nuxt/vite-builder');
  });

  it('is refused once a file of the inventory differs from the one planned with', async () => {
    const { snapshot, clientAssets } = await inventory();
    const { nuxt } = bundled('this build');
    expect(() => restoreClient(nuxt, snapshot, clientAssets)).not.toThrow();
    writeFileSync(join(snapshot, 'server/server.mjs'), 'server of another');
    expect(() => restoreClient(nuxt, snapshot, clientAssets)).toThrow(
      'Client assets differ from the inventory.'
    );
  });
});
