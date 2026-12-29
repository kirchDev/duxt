import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Nuxt } from '@nuxt/schema';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setupSplitPrerender } from '../build/prerender/build';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-icon-provider-'));
  for (const name of ['NITRO_PRESET', 'SERVER_PRESET'])
    vi.stubEnv(name, undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

/** The icon provider `@nuxt/icon` finds when a split build sets it up. */
async function provider(preset?: string, provider?: unknown) {
  const hooks = new Map<string, () => unknown>();
  const nuxt = {
    options: {
      rootDir: root,
      modulesDir: [],
      compatibilityDate: '2026-01-01',
      plugins: [],
      nitro: { preset },
      icon: { mode: 'svg', provider }
    },
    hooks: { beforeEach: () => {} },
    hook: (name: string, handler: () => unknown) => hooks.set(name, handler)
  } as unknown as Nuxt;
  setupSplitPrerender(
    nuxt,
    { operation: 'inventory', plan: join(root, 'plan'), parts: 1 },
    undefined,
    join(root, 'result'),
    join(root, 'staging'),
    new Error('stopped')
  );
  await hooks.get('modules:before')!();
  const { icon } = nuxt.options as unknown as { icon: Record<string, unknown> };
  expect(icon.mode).toBe('svg');
  return icon.provider;
}

const STATIC = { server: 'server', client: 'iconify' };

it('sends the browser of a static preset to the Iconify API', async () => {
  expect(await provider('static')).toEqual(STATIC);
});

it('reads a static preset from NITRO_PRESET', async () => {
  vi.stubEnv('NITRO_PRESET', 'github-pages');
  expect(await provider()).toEqual(STATIC);
});

it.each(['node-server', 'cloudflare-module'])(
  'leaves the provider of %s to @nuxt/icon',
  async (preset) => {
    expect(await provider(preset)).toBeUndefined();
  }
);

it.each(['none', { server: 'server', client: 'none' }])(
  'keeps the provider %j a site sets itself',
  async (own) => {
    expect(await provider('static', own)).toEqual(own);
  }
);
