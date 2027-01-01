import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type { Nuxt } from '@nuxt/schema';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  type CachedPage,
  contentCacheFile,
  readContentCache,
  shareContentCache
} from '../build/content/content-cache';
import { setupSplitPrerender } from '../build/prerender/build';
import type { PageInputs } from '../build/prerender/inputs';
import { pageInputPolicy } from '../build/prerender/page-cache';
import { duxtManifest } from '../build/sections/sections-resolve';

vi.mock('../build/prerender/inputs', async (original) => ({
  ...(await original<object>()),
  captureClient: async () => 'client'
}));
vi.mock('../build/prerender/source-snapshot', () => ({
  writeSourceSnapshotTags: () => {}
}));

/**
 * A split build reads the parse cache many times before its first page. Readers
 * that ask for it share the pages then, and each must get what a read of its
 * own gives.
 */

const workspace = fileURLToPath(new URL('../../..', import.meta.url));
let root: string;
let nuxt: Nuxt;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-shared-pages-'));
  nuxt = { options: { rootDir: root, runtimeConfig: {} } } as unknown as Nuxt;
  mkdirSync(dirname(contentCacheFile(root)), { recursive: true });
  database((db) => {
    db.exec(
      'CREATE TABLE _development_cache (id TEXT PRIMARY KEY, value TEXT, checksum TEXT)'
    );
    write(db, 'docs_main/1.guide.md', '/main/guide');
    write(db, 'docs/2.start.md', '/start');
    write(db, 'docs/1.guide.md', '/guide');
    write(db, 'docs/3.removed.md', '/removed');
    write(db, 'docs/.navigation.yml', '/.navigation');
    write(db, 'docs2/1.guide.md', '/v2/guide');
    write(db, 'gone/1.old.md', '/old');
    db.exec(`INSERT INTO _development_cache VALUES
      ('__DATABASE_VERSION__', 'v1', 'x'), ('docs/4.broken.md', '{', 'x')`);
    // What the last parse still had of `docs`.
    db.exec('CREATE TABLE "_content_docs" (id TEXT PRIMARY KEY)');
    db.exec(`INSERT INTO "_content_docs" VALUES ('docs/.navigation.yml'),
      ('docs/1.guide.md'), ('docs/2.start.md'), ('docs/4.broken.md')`);
  });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function database(change: (db: DatabaseSync) => void) {
  const db = new DatabaseSync(contentCacheFile(root));
  change(db);
  db.close();
}

function write(db: DatabaseSync, id: string, path: string, title = path) {
  db.prepare('INSERT OR REPLACE INTO _development_cache VALUES (?, ?, ?)').run(
    id,
    JSON.stringify({ id, path, title, body: { value: [['p', {}, title]] } }),
    'x'
  );
}

const paths = (pages: { path: string }[] | undefined) =>
  pages?.map(({ path }) => path);

const readShared = (collections: string[], includeNavigation = false) =>
  readContentCache(nuxt, collections, includeNavigation, { shared: true });

it('gives every reader what a read of its own gives', () => {
  const readers: [string[], boolean?][] = [
    [['docs_main'], true],
    [['docs2', 'docs', 'docs_main']],
    [['docs_main', 'docs', 'docs2', 'docs'], true],
    [['docs']],
    [['unknown', 'docs2']],
    [[]]
  ];
  const own = readers.map((reader) => readContentCache(nuxt, ...reader));
  // The order of the ids, without the file that is gone and the broken row.
  expect(own.map(paths)).toEqual([
    ['/main/guide'],
    ['/guide', '/start', '/v2/guide', '/main/guide'],
    ['/.navigation', '/guide', '/start', '/v2/guide', '/main/guide'],
    ['/guide', '/start'],
    ['/v2/guide'],
    []
  ]);
  const shared = () => readers.map((reader) => readShared(...reader));
  expect(shared()).toEqual(own);
  shareContentCache(nuxt);
  expect(shared()).toEqual(own);
});

it('reads a collection once until the pages are dropped', () => {
  const titles = () =>
    readShared(['docs'])!.map(({ content }) => content.title);
  shareContentCache(nuxt);
  const [first] = readShared(['docs'])!;
  database((db) => write(db, 'docs/1.guide.md', '/guide', 'Changed'));
  expect(readShared(['docs_main', 'docs'])![0]).toBe(first);
  expect(titles()).toEqual(['/guide', '/start']);

  // The same call drops what was read, so that it can be collected.
  shareContentCache(nuxt);
  expect(titles()).toEqual(['Changed', '/start']);

  shareContentCache(nuxt, false);
  database((db) => write(db, 'docs/1.guide.md', '/guide', 'Again'));
  expect(titles()).toEqual(['Again', '/start']);
  expect(readShared(['docs'])![0]).not.toBe(readShared(['docs'])![0]);
});

it('keeps the pages of a reader that may change them apart', () => {
  shareContentCache(nuxt);
  // The array is the reader's own either way.
  readShared(['docs'])!.reverse().pop();
  const [own] = readContentCache(nuxt, ['docs'])!;
  own!.path = '/changed';
  own!.content.body = undefined;

  expect(paths(readShared(['docs']))).toEqual(['/guide', '/start']);
  expect(readShared(['docs'])![0]!.content.body).toBeDefined();
});

it('has no pages to share without a cache', () => {
  rmSync(contentCacheFile(root));
  shareContentCache(nuxt);
  expect(readShared(['docs'])).toBeUndefined();
});

// A read of its own takes duxt.app two seconds of every step.
it.each([
  'packages/duxt/modules/redirects.ts',
  'packages/duxt/modules/edition-counterparts.ts',
  'packages/duxt/modules/validate.ts',
  'packages/duxt/modules/search-records.ts',
  'packages/duxt/build/mermaid/setup.ts',
  'packages/duxt/build/prerender/build.ts',
  'packages/duxt-wiki/module.ts',
  'apps/www/modules/create-code.ts',
  'apps/www/modules/unreleased-pages.ts',
  'apps/www/build/page-inputs.ts'
])('%s asks for the shared pages', (file) => {
  const source = readFileSync(join(workspace, file), 'utf8');
  const [, ...calls] = source.split(/\bread(?:ContentCache|Pages)\(/);
  expect(calls.length).toBeGreaterThan(0);
  for (const call of calls)
    expect(call.slice(0, call.indexOf(';'))).toContain('shared: true');
});

/** The hooks a split build adds to a site with one collection. */
function splitBuild(dump: string[], policy: () => PageInputs) {
  const listeners = new Map<string, ((...args: unknown[]) => unknown)[]>();
  const hook = (name: string, listener: () => unknown) =>
    listeners.set(name, [...(listeners.get(name) ?? []), listener]);
  Object.assign(nuxt, {
    hook,
    hooks: {
      beforeEach: (listener: () => unknown) => hook('before each', listener),
      hookOnce: hook
    },
    apps: {},
    [pageInputPolicy]: policy
  });
  Object.assign(nuxt.options, {
    workspaceDir: root,
    _layers: [],
    app: {},
    appConfig: {
      duxt: { resolvedSources: duxtManifest([{ path: 'docs' }]) }
    },
    runtimeConfig: { app: {} },
    nitro: { preset: 'static' },
    icon: { provider: 'server' },
    plugins: [],
    build: {
      templates: [
        {
          filename: 'content/manifest.ts',
          options: { manifest: { dump: { docs: dump } } }
        }
      ]
    }
  });
  const result = join(root, 'result');
  mkdirSync(result);
  const stopped = new Error('planned');
  setupSplitPrerender(
    nuxt,
    { operation: 'inventory', plan: join(root, 'plan'), parts: 1 },
    undefined,
    result,
    join(root, 'staging'),
    stopped
  );
  const call = async (name: string, ...args: unknown[]) => {
    for (const listener of listeners.get('before each') ?? [])
      listener({ name });
    for (const listener of listeners.get(name) ?? []) await listener(...args);
  };
  return { call, stopped };
}

it('shares them in a split build, but not while it bundles or renders', async () => {
  const first = () => readShared(['docs'])?.[0];
  const held: Record<string, CachedPage | undefined> = {};
  const { call, stopped } = splitBuild([], () => {
    held.policy = first();
    return { content: [], byPath: new Map() };
  });

  held.early = first();
  await call('modules:before');
  await call('modules:done');
  expect(held.policy).not.toBe(held.early);
  expect(first()).toBe(held.policy);

  await call('build:before');
  const bundled = first();
  expect(bundled).not.toBe(held.policy);
  expect(first()).toBe(bundled);

  let planned!: (event: { name: string; args: unknown[] }) => void;
  await call('nitro:build:before');
  await call('nitro:init', {
    hooks: {
      hook: () => {},
      beforeEach: () => {},
      afterEach: (listener: typeof planned) => (planned ??= listener)
    },
    options: {
      preset: 'static',
      output: { publicDir: join(root, 'public') },
      prerender: { ignore: [], concurrency: 1, crawlLinks: true },
      publicAssets: [],
      routeRules: {}
    }
  });
  // The plan is made from the shared pages, and nobody has them after that.
  rmSync(contentCacheFile(root));
  expect(first()).toBe(bundled);
  const routes = new Set(['/']);
  expect(() => planned({ name: 'prerender:routes', args: [routes] })).toThrow(
    stopped
  );
  expect(first()).toBeUndefined();
});

it('keeps the id of every page for a row the site leaves to one of them', async () => {
  const dump = ['CREATE docs; -- structure', 'INSERT a page;'];
  const { call } = splitBuild(dump, () => ({
    dump: { docs: [dump[0]!] },
    content: [],
    byPath: new Map()
  }));
  const id = async () => {
    await call('modules:done');
    return nuxt.options.buildId;
  };
  await call('modules:before');
  const before = await id();
  dump[1] = 'INSERT an edited page;';
  expect(await id()).toBe(before);
  dump[0] = 'CREATE docs with another column; -- structure';
  expect(await id()).not.toBe(before);
});
