import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Nuxt } from '@nuxt/schema';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setupSplitPrerender } from '../build/prerender/build';
import type { PageInputPolicy } from '../build/prerender/inputs';
import { pageInputPolicy } from '../build/prerender/page-cache';
import { hashBytes, type PrerenderPlan } from '../build/prerender/plan';
import { duxtManifest } from '../build/sections/sections-resolve';
import duxtParallelPrerender from '../modules/parallel-prerender';
import { importNitropack } from '../modules/redirects';

// The site has no Content database and no client bundle.
vi.mock('../build/content/content-cache', () => ({
  separateParseCache: () => undefined,
  shareContentCache: () => {},
  readContentCache: () => [],
  snapshotParseCache: () => {}
}));
vi.mock('../build/prerender/inputs', async (original) => ({
  ...(await original<object>()),
  captureClient: async () => 'client',
  resolvedContent: () => ({}),
  splitBuildId: () => 'a'.repeat(64),
  restoreClient: () => {}
}));
vi.mock('../build/prerender/source-snapshot', () => ({
  writeSourceSnapshotTags: () => {}
}));

const pages = ['/', '/page/1', '/page/2', '/page/3', '/page/4'];
const SITE: Record<string, string> = {
  'routes/index.ts': `export default eventHandler((event) => {
  setHeader(event, 'content-type', 'text/html');
  return '<a href="/page/1">1</a>';
});`,
  // The card is known to the renderer of its page alone, as in nuxt-og-image.
  'routes/page/[id].ts': `export default eventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!;
  if (process.env.FATAL === id) process.exit(7);
  (globalThis as any).cards = { ...(globalThis as any).cards, [id]: 'card ' + id };
  if (process.env.FRAGMENTS) await $fetch('/fragment/' + id);
  setHeader(event, 'content-type', 'text/html');
  setHeader(event, 'x-nitro-prerender', '/_og/s/o_' + id + '.png');
  return '<h1>' + id + '</h1>' + 'x'.repeat(id === '4' ? 2 ** 25 : 0);
});`,
  'routes/_og/s/[card].ts': `export default eventHandler((event) => {
  const id = /o_(.*)\\.png/.exec(getRouterParam(event, 'card')!)![1];
  const card = (globalThis as any).cards?.[id];
  if (!card || process.env.OMIT_CARD === id) throw createError({ statusCode: 404 });
  setHeader(event, 'content-type', 'image/png');
  return Buffer.from(card);
});`,
  // Nitro reads the routes a page registers, and not those of a request the
  // page makes on its way.
  'routes/fragment/[id].ts': `export default eventHandler((event) => {
  setHeader(event, 'content-type', 'text/html');
  setHeader(event, 'x-nitro-prerender', '/unplanned/' + getRouterParam(event, 'id'));
  return '<p>';
});`,
  'plugins/threads.ts': `import { appendFileSync } from 'node:fs';
import { threadId } from 'node:worker_threads';
export default defineNitroPlugin((nitro) => {
  const notes = process.env.NOTES;
  const note = (name) => appendFileSync(notes + name, threadId + '\\n');
  nitro.hooks.hook('request', () => note('.rendered'));
  if (!threadId) return;
  note('.started');
  process.on('exit', () => note('.ended'));
});`
};

let root: string;
let policy: PageInputPolicy | undefined;
beforeEach(() => {
  policy = undefined;
  root = mkdtempSync(join(tmpdir(), 'duxt-shard-threads-'));
  for (const [file, content] of Object.entries(SITE)) {
    mkdirSync(dirname(join(root, 'site', file)), { recursive: true });
    writeFileSync(join(root, 'site', file), content);
  }
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

interface Nitro {
  close: () => Promise<void>;
  hooks: { beforeEach: (run: (event: { name: string }) => void) => void };
}

/**
 * One `duxt prerender` command, with the Nitro that Nuxt builds with. It says
 * why the build stopped, which is `done` where the command stopped it itself.
 *
 * `damage` gets the folder of the receipts, once every renderer has closed.
 */
async function run(
  name: string,
  operation: 'inventory' | 'render',
  workers?: string,
  part = 1,
  damage?: (receipts: string) => void
) {
  vi.stubEnv('DUXT_PRERENDER_WORKERS', workers);
  vi.stubEnv('NOTES', join(root, name));
  const [staging, result] = [join(root, name, 'staging'), join(root, name)];
  mkdirSync(staging, { recursive: true });

  const i18n = {
    defaultLocale: 'en-GB',
    strategy: 'prefix_except_default',
    locales: ['en-GB']
  };
  const site = join(root, 'site');
  const hooks: [string, (argument?: unknown) => unknown][] = [];
  const nuxt = {
    options: {
      rootDir: site,
      _layers: [{ config: { rootDir: site, srcDir: site, i18n } }],
      appConfig: {
        duxt: {
          resolvedSources: duxtManifest(
            [{ path: 'docs', locales: ['en-GB'] }],
            {
              defaultLocale: 'en-GB'
            }
          )
        }
      },
      runtimeConfig: { app: {} },
      plugins: [],
      icon: { provider: 'server' },
      nitro: {},
      i18n
    },
    apps: {},
    [pageInputPolicy]: policy,
    hooks: {
      beforeEach: (handler: (event: { name: string }) => void) =>
        handler({ name: 'modules:done' }),
      hookOnce: (_name: string, handler: () => void) => handler()
    },
    hook: (...hook: (typeof hooks)[number]) => hooks.push(hook)
  } as unknown as Nuxt;
  const call = async (event: string, argument?: unknown) => {
    for (const [name, handler] of hooks)
      if (name === event) await handler(argument);
  };

  const plan = join(root, 'plan');
  const frozen = operation === 'render' ? readPlan() : undefined;
  const stopped = new Error('done');
  setupSplitPrerender(
    nuxt,
    frozen
      ? { operation: 'render', plan, part, parts: frozen.parts, output: result }
      : { operation: 'inventory', plan, parts: 1 },
    frozen,
    frozen ? result : plan,
    staging,
    stopped
  );
  duxtParallelPrerender({}, nuxt);
  if (policy) await call('modules:before');
  await call('nitro:build:before');

  const { createNitro, prepare, prerender } = (await importNitropack({
    options: {
      rootDir: fileURLToPath(new URL('..', import.meta.url)),
      modulesDir: []
    }
  } as unknown as Nuxt)) as unknown as {
    createNitro: (config: object) => Promise<Nitro>;
    prepare: (nitro: Nitro) => Promise<void>;
    prerender: (nitro: Nitro) => Promise<void>;
  };
  const nitro = await createNitro({
    rootDir: site,
    srcDir: site,
    buildDir: join(staging, 'build'),
    output: { dir: join(staging, 'nitro') },
    preset: 'static',
    logLevel: 0,
    compatibilityDate: '2026-01-01',
    prerender: { routes: pages, crawlLinks: true, concurrency: 4 }
  });
  nitro.hooks.beforeEach(({ name }) => {
    if (name === 'prerender:done') damage?.(join(staging, 'registered-routes'));
  });
  await call('nitro:init', nitro);
  await prepare(nitro);
  const reason = ({ message }: Error) => message;
  const stop = await prerender(nitro).catch(reason);
  const refusal = await call('close').catch(reason);
  // The command stops the build before its last hook. It ends them anyway.
  await nitro.close();
  expect(threads(`${name}.ended`)).toEqual(threads(`${name}.started`));
  return refusal ?? stop;
}

const readPlan = () =>
  JSON.parse(
    readFileSync(join(root, 'plan/plan.json'), 'utf8')
  ) as PrerenderPlan;

/** What a command left of a shard. */
function shard(name: string) {
  const publicDir = join(root, name, 'public');
  return {
    // How long a page took is the one thing that may differ.
    part: JSON.parse(
      readFileSync(join(root, name, 'part.json'), 'utf8'),
      (key, value: unknown) => (key === 'renderMs' ? undefined : value)
    ) as { routes: { route: string }[] },
    files: readdirSync(publicDir, { recursive: true, withFileTypes: true })
      .filter((file) => file.isFile())
      .map((file) => join(file.parentPath, file.name))
      .map((file) => [
        relative(publicDir, file).split(sep).join('/'),
        hashBytes(readFileSync(file))
      ])
      .toSorted(([one], [other]) => one!.localeCompare(other!))
  };
}

/** The threads that did something, by the file they noted it in. */
const threads = (name: string) =>
  new Set(
    existsSync(join(root, name))
      ? readFileSync(join(root, name), 'utf8').trim().split('\n')
      : []
  );

it('renders a shard on several threads as on one', async () => {
  mkdirSync(join(root, 'plan'));
  expect(await run('inventory', 'inventory')).toBe('done');
  expect(await run('one', 'render')).toBe('done');
  expect(await run('several', 'render', '2')).toBe('done');

  expect(shard('several')).toEqual(shard('one'));
  expect(shard('one').part.routes.map(({ route }) => route)).toEqual([
    '/',
    ...[1, 2, 3, 4].map((id) => `/_og/s/o_${id}.png`),
    ...pages.slice(1)
  ]);

  expect(threads('one.rendered')).toEqual(new Set(['0']));
  const rendered = threads('several.rendered');
  expect([rendered.size, rendered.has('0')]).toEqual([2, false]);
});

// The split leaves a shard what it leaves it. `run` waits for every thread.
it.each([
  ['fewer pages than threads', ['/', '/page/1', '/page/2']],
  ['one large page', ['/page/4']],
  ['no page', []]
])('renders a shard with %s as one thread does', async (_case, owned) => {
  mkdirSync(join(root, 'plan'));
  await run('inventory', 'inventory');
  const plan = readPlan();
  plan.parts = 2;
  for (const route of plan.routes)
    route.owner = owned.includes(route.path) ? 2 : 1;
  writeFileSync(join(root, 'plan/plan.json'), JSON.stringify(plan));

  expect(await run('one', 'render', '1', 2)).toBe('done');
  expect(await run('several', 'render', '4', 2)).toBe('done');
  expect(shard('several')).toEqual(shard('one'));
  expect(
    shard('one')
      .part.routes.map(({ route }) => route)
      .filter((route) => pages.includes(route))
  ).toEqual(owned);
  // All of them start with the first page. Without one, one runs the plugins.
  expect(threads('several.started').size).toBe(owned.length ? 4 : 1);
});

it.each(['1', '2'])(
  'refuses what the pages registered outside the inventory, on %s thread(s)',
  async (workers) => {
    mkdirSync(join(root, 'plan'));
    await run('inventory', 'inventory');
    vi.stubEnv('FRAGMENTS', '1');

    expect(await run('open', 'render', workers)).toContain(
      `outside the inventory: ${[1, 2, 3, 4].map((id) => `/unplanned/${id}`).join(', ')}.`
    );
  }
);

it('refuses a shard when what a renderer registered is lost', async () => {
  mkdirSync(join(root, 'plan'));
  await run('inventory', 'inventory');
  const lists = (receipts: string) =>
    readdirSync(receipts)
      .filter((name) => name.endsWith('.json'))
      .map((name) => join(receipts, name));
  const write = (text: string) => (receipts: string) =>
    writeFileSync(lists(receipts)[0]!, text);
  const cases: Record<string, (receipts: string) => void> = {
    'one list': (receipts) => rmSync(lists(receipts)[1]!),
    'every list': (receipts) => lists(receipts).forEach((list) => rmSync(list)),
    'the whole folder': (receipts) => rmSync(receipts, { recursive: true }),
    'all in the folder': (receipts) => {
      rmSync(receipts, { recursive: true });
      mkdirSync(receipts);
    },
    'the end of a list': write('["/page/1"'),
    'a list that is none': write('null'),
    'a route in a list': write('[null]'),
    'a renderer that signed up': (receipts) => {
      const file = join(receipts, 'renderers');
      writeFileSync(file, readFileSync(file, 'utf8').split('\n')[0]!);
    }
  };
  for (const [lost, damage] of Object.entries(cases)) {
    const stop = await run(lost, 'render', '2', 1, damage);
    expect(stop, lost).toMatch(/^Cannot tell which routes the pages of this/);
    expect(existsSync(join(root, lost, 'part.json')), lost).toBe(false);
  }
  const one = cases['every list'];
  expect(await run('one', 'render', '1', 1, one)).toMatch(/0\.json/);
});

it('refuses a missing static image registered by a page on the website', async () => {
  policy = () => ({ content: '', byPath: new Map(), groupTranslations: true });
  mkdirSync(join(root, 'plan'));
  expect(await run('inventory', 'inventory')).toBe('done');
  expect(await run('intact', 'render', '2')).toBe('done');
  expect(
    shard('intact').part.routes.find(({ route }) => route === '/page/3')
  ).toMatchObject({ assets: ['/_og/s/o_3.png'] });
  vi.stubEnv('OMIT_CARD', '3');
  expect(await run('incomplete', 'render', '2')).toContain(
    'missing the static Open Graph image /_og/s/o_3.png for /page/3'
  );
  expect(existsSync(join(root, 'incomplete/part.json'))).toBe(false);
});

it('leaves no part behind when a thread died', async () => {
  mkdirSync(join(root, 'plan'));
  await run('inventory', 'inventory');
  vi.stubEnv('FATAL', '3');

  expect(await run('dead', 'render', '2')).toMatch(
    /^duxt: a prerender thread died \(exit code 7\) while it rendered .*\/page\/3\b/
  );
  expect(existsSync(join(root, 'dead/part.json'))).toBe(false);
});
