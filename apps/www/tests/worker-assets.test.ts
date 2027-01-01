import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, expect, it } from 'vitest';
import { importNitropack } from '../../../packages/duxt/modules/redirects';
import workerAssets from '../modules/worker-assets';

type Hook = (name: string, run: (...args: never[]) => unknown) => void;
type Nitro = {
  options: Record<string, unknown>;
  hooks: { hook: Hook };
  close: () => Promise<void>;
};
type Worker = {
  fetch: (request: Request, env: object, context: object) => Promise<Response>;
};

const nitropack = (await importNitropack({
  options: {
    rootDir: fileURLToPath(new URL('../../../packages/duxt', import.meta.url))
  }
} as Parameters<typeof importNitropack>[0])) as unknown as {
  createNitro: (config: object) => Promise<Nitro>;
} & Record<
  'prepare' | 'copyPublicAssets' | 'build',
  (nitro: Nitro) => Promise<void>
>;

const root = mkdtempSync(join(tmpdir(), 'www-worker-assets-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const publicDir = join(root, 'public');
for (const file of [
  'index.html',
  'docs/index.html',
  'docs/_payload.json',
  '.well-known/security.txt',
  'a b.txt',
  '%C3%BCber.txt'
]) {
  mkdirSync(dirname(join(publicDir, file)), { recursive: true });
  writeFileSync(join(publicDir, file), file);
}

/** Registers the module on one Nitro, as Nuxt does on `nitro:init`. */
function register(nitro: Pick<Nitro, 'options' | 'hooks'>) {
  const nuxt = {
    hook(name: string, setup: (nitro: object) => void) {
      expect(name).toBe('nitro:init');
      setup(nitro);
    }
  };
  workerAssets({}, nuxt as unknown as Parameters<typeof workerAssets>[1]);
}

/** A Worker built by the installed Nitro, and the asset table it bundled. */
async function buildWorker(name: string, withModule: boolean, route?: string) {
  const dir = join(root, name);
  let table: Record<string, unknown> | undefined;
  const nitro = await nitropack.createNitro({
    rootDir: root,
    srcDir: join(root, 'server'),
    buildDir: join(dir, 'build'),
    output: { dir: join(dir, 'output') },
    publicAssets: [{ dir: publicDir }],
    preset: 'cloudflare-module',
    compatibilityDate: '2026-01-01',
    logLevel: 0,
    handlers: route ? [{ route: '/own', handler: route }] : []
  });
  if (withModule) register(nitro);
  nitro.hooks.hook('rollup:before', ((
    _nitro: Nitro,
    config: { plugins: unknown }
  ) => {
    config.plugins = [
      config.plugins,
      {
        name: 'read-asset-table',
        transform(code: string, id: string) {
          if (id.endsWith('#nitro-internal-virtual/public-assets-data'))
            table = JSON.parse(code.slice('export default '.length, -1));
        }
      }
    ];
  }) as (...args: never[]) => void);

  await nitropack.prepare(nitro);
  await nitropack.copyPublicAssets(nitro);
  // Links only reach the folder after Nitro copied the public files.
  const output = join(dir, 'output/public');
  symlinkSync(join(publicDir, 'index.html'), join(output, 'linked.html'));
  symlinkSync(join(publicDir, 'docs'), join(output, 'linked'));
  if (withModule) symlinkSync(join(root, 'gone'), join(output, 'broken.html'));
  await nitropack.build(nitro);
  await nitro.close();

  const entry = pathToFileURL(join(dir, 'output/server/index.mjs')).href;
  const { default: worker } = (await import(entry)) as { default: Worker };
  return { table: table!, worker };
}

/** Whether the Worker hands the request for `path` to the asset binding. */
async function asksForAsset(worker: Worker, path: string) {
  let asked = false;
  await worker.fetch(
    new Request(new URL(path, 'https://site.test')),
    {
      ASSETS: {
        fetch: () => {
          asked = true;
          return new Response();
        }
      }
    },
    { waitUntil() {}, passThroughOnException() {} }
  );
  return asked;
}

it('bundles the names of the public files and answers as before', async () => {
  const [before, after] = [
    await buildWorker('before', false),
    await buildWorker('after', true)
  ];

  // Nitro's own table decides which names there have to be.
  expect(before.table['/docs/index.html']).toHaveProperty('etag');
  expect(Object.entries(after.table)).toEqual(
    Object.keys(before.table)
      .sort()
      .map((path) => [path, 1])
  );
  expect(Object.keys(after.table)).toEqual([
    '/.well-known/security.txt',
    '/a b.txt',
    '/docs/_payload.json',
    '/docs/index.html',
    '/index.html',
    '/linked.html',
    '/linked/_payload.json',
    '/linked/index.html',
    '/über.txt'
  ]);

  const answers: Record<string, boolean> = {};
  for (const path of [...Object.keys(before.table), '/docs', '/missing.html']) {
    answers[path] = await asksForAsset(after.worker, path);
    expect(answers[path], path).toBe(await asksForAsset(before.worker, path));
  }
  expect(answers).toMatchObject({
    '/docs/index.html': true,
    '/.well-known/security.txt': true,
    '/docs': false,
    '/missing.html': false
  });
});

it.each([
  [
    'with a function of Nitro',
    `import { getAsset } from '#nitro-internal-virtual/public-assets';
export default eventHandler(() => getAsset('/index.html').etag);
`
  ],
  [
    'directly',
    `import assets from '#nitro-internal-virtual/public-assets-data';
export default eventHandler(() => assets['/index.html'].etag);
`
  ]
])('stops a site that reads the table itself, %s', async (_how, source) => {
  const route = join(root, 'own.ts');
  writeFileSync(route, source);
  await expect(buildWorker('own', true, route)).rejects.toThrow(
    "own.ts reads Nitro's table of the public files."
  );
});

it.each([
  ['another preset', { preset: 'node-server' }],
  ['development', { dev: true }],
  ['static output', { static: true }],
  ['a Worker that serves its files itself', { serveStatic: 'inline' }]
])('keeps the table of Nitro for %s', (_case, overrides) => {
  const hooks: string[] = [];
  register({
    options: { preset: 'cloudflare-module', ...overrides },
    hooks: { hook: (name) => void hooks.push(name) }
  });
  expect(hooks).toEqual([]);

  register({
    options: { preset: 'cloudflare-module' },
    hooks: { hook: (name) => void hooks.push(name) }
  });
  expect(hooks).toEqual(['rollup:before']);
});
