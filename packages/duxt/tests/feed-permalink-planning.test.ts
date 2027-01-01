import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Nuxt } from '@nuxt/schema';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { duxtRedirectTables } from '../modules/redirects';
import type { PrerenderPlan } from '../build/prerender/plan';
import { setupSplitPrerender } from '../build/prerender/build';
import { duxtManifest } from '../build/sections/sections-resolve';

const cache = vi.hoisted(() => ({
  pages: [] as {
    path: string;
    collection: string;
    content: { rawbody: string };
  }[]
}));
vi.mock('../build/content/content-cache', () => ({
  shareContentCache: () => {},
  snapshotParseCache: () => {},
  readContentCache: () => cache.pages
}));
vi.mock('../build/prerender/inputs', async (original) => ({
  ...(await original<object>()),
  captureClient: async () => 'client'
}));
vi.mock('../build/prerender/source-snapshot', () => ({
  writeSourceSnapshotTags: () => {}
}));

const sourceLocales = ['en-GB', 'de-DE', 'fr-FR', 'zh-CN', 'zh-TW'];
const sources = duxtManifest(
  [
    { path: 'docs', version: 'v2', default: true, locales: sourceLocales },
    { path: 'docs-v1', version: 'v1', locales: sourceLocales }
  ],
  { defaultLocale: 'en-GB' }
);

/** Write `path` in each of the locales, in the version its prefix names. */
function write(path: string, locales: string[], rawbody = 'Text.') {
  for (const locale of locales) {
    const source = sources.find(
      (entry) =>
        entry.isDefault === !path.startsWith('/v1/') &&
        (locale === 'en-GB' ? entry.isDefaultLocale : entry.locale === locale)
    );
    if (!source) throw new Error(`No source for ${path} in ${locale}.`);
    cache.pages.push({
      path,
      collection: source.collection,
      content: { rawbody }
    });
  }
}

interface Site {
  /** `feed.path` in the site's `app.config.ts`. */
  feed?: string;
  /** `feed.path` in `appConfig` of its `nuxt.config.ts`. */
  nuxtFeed?: string;
  locales?: string[];
  isStatic?: boolean;
  retired?: Record<string, string>;
}

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-feed-plan-'));
  cache.pages = [];
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** Every route below a locale segment that the inventory of the site holds. */
async function localized({
  feed,
  nuxtFeed,
  locales = ['en-GB', 'de-DE'],
  isStatic = true,
  retired = {}
}: Site) {
  const result = join(root, 'result');
  mkdirSync(result);
  if (feed)
    writeFileSync(
      join(root, 'app.config.ts'),
      `export default { duxt: ${JSON.stringify({ feed: { path: feed } })} };\n`
    );
  const hooks = new Map<string, (argument?: unknown) => unknown>();
  const i18n = { defaultLocale: 'en-GB', strategy: 'no_prefix', locales };
  const nuxt = {
    options: {
      rootDir: root,
      _layers: [{ config: { rootDir: root, srcDir: root, i18n } }],
      appConfig: {
        duxt: {
          resolvedSources: sources,
          ...(nuxtFeed && { feed: { path: nuxtFeed } })
        }
      },
      runtimeConfig: {},
      nitro: {},
      i18n
    },
    apps: {},
    hook: (name: string, handler: () => unknown) => hooks.set(name, handler)
  } as unknown as Nuxt;
  duxtRedirectTables(nuxt).sectionTargets = retired;

  const stopped = new Error('stopped');
  setupSplitPrerender(
    nuxt,
    { operation: 'inventory', plan: join(root, 'plan'), parts: 1 },
    undefined,
    result,
    join(root, 'staging'),
    stopped
  );
  await hooks.get('nitro:build:before')!();
  let routesAdded!: (event: { name: string; args: unknown[] }) => void;
  hooks.get('nitro:init')!({
    hooks: {
      afterEach: (handler: typeof routesAdded) => (routesAdded = handler)
    },
    options: {
      static: isStatic,
      preset: isStatic ? 'static' : 'node-server',
      output: { publicDir: join(root, 'public') },
      prerender: { crawlLinks: true, ignore: [], concurrency: 1 },
      publicAssets: [],
      routeRules: {}
    }
  });
  expect(() =>
    routesAdded({ name: 'prerender:routes', args: [new Set()] })
  ).toThrow(stopped);

  const { routes } = JSON.parse(
    readFileSync(join(result, 'plan.json'), 'utf8')
  ) as PrerenderPlan;
  return routes
    .map(({ path }) => path)
    .filter((path) => sourceLocales.includes(path.split('/')[1]!));
}

it('plans the feed permalinks of articles written in another language', async () => {
  write('/news', ['en-GB', 'de-DE']);
  write('/news/both', ['en-GB', 'de-DE']);
  write('/news/only-german', ['de-DE']);
  write('/news/only-english', ['en-GB']);
  write('/news/only-french', ['fr-FR']);
  write('/news/empty', ['en-GB', 'de-DE'], '');
  write('/guide', ['en-GB', 'de-DE']);

  expect(await localized({ feed: '/news' })).toEqual([
    '/de-DE/news/both',
    '/de-DE/news/both.md',
    '/de-DE/news/empty',
    '/de-DE/news/only-german',
    '/de-DE/news/only-german.md'
  ]);
});

it('plans no permalink for an older version, which the feed leaves out', async () => {
  write('/v1/news/old', ['en-GB', 'de-DE']);

  expect(await localized({ feed: '/v1/news' })).toEqual([]);
});

it.each<[string, Site]>([
  ['without a feed', {}],
  ['that is not static', { feed: '/news', isStatic: false }]
])('plans no permalink for a build %s', async (_name, site) => {
  write('/news/both', ['en-GB', 'de-DE']);

  expect(await localized(site)).toEqual([]);
});

it('reads the feed from app.config.ts before nuxt.config.ts', async () => {
  write('/news/both', ['en-GB', 'de-DE']);
  write('/blog/both', ['en-GB', 'de-DE']);

  expect(await localized({ feed: '/news', nuxtFeed: '/blog' })).toEqual([
    '/de-DE/news/both',
    '/de-DE/news/both.md'
  ]);
});

it('reads a feed set in nuxt.config.ts alone', async () => {
  write('/news/both', ['en-GB', 'de-DE']);

  expect(await localized({ nuxtFeed: '/news' })).toEqual([
    '/de-DE/news/both',
    '/de-DE/news/both.md'
  ]);
});

it('keeps the two Chinese scripts apart', async () => {
  write('/news/both', ['zh-CN', 'zh-TW']);
  write('/news/simplified', ['en-GB', 'zh-CN']);
  write('/news/retired', ['zh-CN', 'zh-TW']);

  const routes = await localized({
    feed: '/news',
    locales: ['en-GB', 'zh-CN', 'zh-TW'],
    retired: { '/news/retired': '/news/both' }
  });
  // The Markdown of every page is planned per reader on such a site.
  expect(routes.filter((path) => !path.endsWith('.md'))).toEqual([
    '/zh-CN/news/both',
    '/zh-CN/news/simplified',
    '/zh-TW/news/both'
  ]);
  expect(routes).toContain('/zh-TW/news/both.md');
});
