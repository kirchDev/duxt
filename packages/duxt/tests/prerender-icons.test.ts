import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import type { Nuxt } from '@nuxt/schema';
import { afterAll, beforeAll, expect, it } from 'vitest';
import duxtPrerenderIcons from '../modules/prerender-icons';
import config from '../nuxt.config';

const layer = fileURLToPath(new URL('..', import.meta.url));

/** The module as the layer registers it. */
const module = config.modules!.find((path) =>
  String(path).endsWith('/prerender-icons.ts')
);

/** An Iconify API that takes longer than `@nuxt/icon` waits for an icon. */
const api = createServer(async ({ url }, response) => {
  const icons = new URL(url!, 'http://api').searchParams.get('icons')!;
  const known = icons.split(',').filter((name) => name !== 'gone');
  await delay(2000);
  response.setHeader('content-type', 'application/json').end(
    JSON.stringify({
      prefix: 'fixture',
      icons: Object.fromEntries(
        known.map((name) => [name, { body: `<path d="${name}"/>` }])
      ),
      not_found: icons.split(',').filter((name) => !known.includes(name))
    })
  );
});

let root: string;
let warnings: string[];
beforeAll(async () => {
  await once(api.listen(0, '127.0.0.1'), 'listening');
  const { port } = api.address() as AddressInfo;
  root = mkdtempSync(join(tmpdir(), 'duxt-prerender-icons-'));
  const files = {
    'package.json': '{ "private": true, "type": "module" }',
    'nuxt.config.ts': `export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  modules: ['@nuxt/icon', ${JSON.stringify(module)}],
  icon: { mode: 'svg', iconifyApiEndpoint: 'http://127.0.0.1:${port}' },
  nitro: {
    preset: 'node-server',
    prerender: { routes: ['/built', '/own'], crawlLinks: false }
  }
});`,
    'app/pages/[icon].vue': `<template>
  <div><Icon :name="'fixture:' + $route.params.icon" /><Icon name="fixture:gone" /></div>
</template>`,
    // Stands in for an app.config.ts, which would limit every page.
    'app/plugins/own.ts': `export default defineNuxtPlugin({
  enforce: 'pre',
  setup() {
    if (useRoute().path === '/own') useAppConfig().icon.fetchTimeout = 1000;
  }
});`
  };
  symlinkSync(join(layer, 'node_modules'), join(root, 'node_modules'), 'dir');
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), content);
  }
  const log = await new Promise<string>((resolve, reject) =>
    execFile(
      process.execPath,
      ['node_modules/nuxt/bin/nuxt.mjs', 'build'],
      {
        cwd: root,
        env: {
          ...process.env,
          NODE_ENV: 'production',
          // Vitest sets it, and the build logs nothing where it is set.
          TEST: undefined,
          NO_COLOR: '1',
          NUXT_TELEMETRY_DISABLED: '1'
        },
        timeout: 110_000
      },
      (error, stdout, stderr) =>
        error ? reject(new Error(stdout + stderr)) : resolve(stdout + stderr)
    )
  );
  warnings = log.split('\n').filter((line) => line.includes('[Icon]'));
}, 120_000);
afterAll(() => {
  api.close();
  rmSync(root, { recursive: true, force: true });
});

const prerendered = (page: string) =>
  readFileSync(join(root, '.output/public', page, 'index.html'), 'utf8');

it('writes an icon that took longer than a server waits', () => {
  expect(prerendered('built')).toContain('<path d="built"');
});

it('goes on without an icon that does not exist, and names it', () => {
  expect(warnings).toContainEqual(
    expect.stringMatching(/failed to load icon `?fixture:gone/)
  );
  expect(prerendered('built')).not.toContain('<path d="gone"');
});

it('keeps the limit a site set', () => {
  expect(prerendered('own')).not.toContain('<path d="own"');
  expect(warnings).toContainEqual(
    expect.stringMatching(/fixture:own`? timed out after 1000ms/)
  );

  // In nuxt.config, where the default limit can be a choice as well.
  const nuxt = { options: { icon: { fetchTimeout: 1500 }, plugins: [] } };
  duxtPrerenderIcons({}, nuxt as unknown as Nuxt);
  expect(nuxt.options.plugins).toEqual([]);
});

it('keeps the limit of a running server', async () => {
  const free = createServer().listen(0, '127.0.0.1');
  await once(free, 'listening');
  const { port } = free.address() as AddressInfo;
  await new Promise((resolve) => free.close(resolve));

  const server = spawn(
    process.execPath,
    [join(root, '.output/server/index.mjs')],
    { env: { ...process.env, HOST: '127.0.0.1', PORT: String(port) } }
  );
  let log = '';
  for (const stream of [server.stdout, server.stderr])
    stream.on('data', (data) => (log += data));
  try {
    await expect.poll(() => log, { timeout: 20_000 }).toContain('Listening');
    const response = await fetch(`http://127.0.0.1:${port}/live`);
    expect(await response.text()).not.toContain('<path d="live"');
    expect(log).toMatch(/fixture:live`? timed out after 1500ms/);
  } finally {
    server.kill();
  }
});
