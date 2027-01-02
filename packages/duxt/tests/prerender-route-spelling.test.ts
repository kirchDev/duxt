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
import { pageInputPolicy } from '../build/prerender/page-cache';
import { duxtManifest } from '../build/sections/sections-resolve';
import { extractPayload, readSitemapEntry } from './fixtures/split-assembly';

const cache = vi.hoisted(() => ({
  pages: [] as {
    path: string;
    collection: string;
    content: { rawbody: string };
  }[]
}));
vi.mock('../build/content/content-cache', () => ({
  separateParseCache: () => undefined,
  shareContentCache: () => {},
  snapshotParseCache: () => {},
  readContentCache: () => cache.pages
}));
vi.mock('../build/prerender/inputs', async (original) => ({
  ...(await original<object>()),
  captureClient: async () => 'client',
  resolvedContent: () => ({}),
  restoreClient: () => {},
  splitBuildId: () => 'a'.repeat(64)
}));
vi.mock('../build/prerender/source-snapshot', () => ({
  writeSourceSnapshotTags: () => {}
}));

const sources = duxtManifest([{ path: 'docs', locales: ['en-GB', 'de-DE'] }], {
  defaultLocale: 'en-GB'
});

type Ignore = (path: string) => boolean;
type RenderedPage = {
  route: string;
  fileName: string;
  contentType: string;
  contents: string;
  duxtAnalysis?: Record<string, unknown>;
  _sitemap?: { loc: string };
};

const readJson = (path: string) =>
  JSON.parse(readFileSync(path, 'utf8')) as PrerenderPlan;

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-route-spelling-'));
  writeFileSync(
    join(root, 'app.config.ts'),
    `export default { duxt: { feed: { path: '/news' } } };\n`
  );
  cache.pages = [
    ['/', 'en-GB'],
    ['/guide', 'en-GB'],
    ['/v1.2', 'en-GB'],
    ['/news/first', 'en-GB'],
    ['/news/first', 'de-DE']
  ].map(([path, locale]) => ({
    path: path!,
    collection: sources.find((source) =>
      locale === 'en-GB' ? source.isDefaultLocale : source.locale === locale
    )!.collection,
    content: { rawbody: 'Text.' }
  }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

/**
 * What the single shard of the site asks Nitro for, which links it takes, and
 * what it writes down once its pages are there.
 */
async function render(
  i18nOptions: { trailingSlash?: boolean; strategy?: string },
  siteIgnore: (string | RegExp)[] = [],
  parts = 1,
  groupTranslations = false
) {
  const i18n = {
    defaultLocale: 'en-GB',
    strategy: 'no_prefix',
    locales: ['en-GB', 'de-DE'],
    ...i18nOptions
  };
  const planned = join(root, 'plan');
  mkdirSync(planned);
  const clock = vi.spyOn(performance, 'now');

  const start = async (operation: 'inventory' | 'render') => {
    const hooks = new Map<string, (argument?: unknown) => unknown>();
    const nuxt = {
      options: {
        rootDir: root,
        _layers: [{ config: { rootDir: root, srcDir: root, i18n } }],
        appConfig: { duxt: { resolvedSources: sources } },
        runtimeConfig: { app: {} },
        nitro: {},
        plugins: [],
        i18n
      },
      apps: { default: { pages: [{ path: '/about' }] } },
      hooks: {
        beforeEach: (handler: (event: { name: string }) => void) =>
          handler({ name: 'modules:done' }),
        hookOnce: (_name: string, handler: () => void) => handler()
      },
      hook: (name: string, handler: () => unknown) => hooks.set(name, handler),
      [pageInputPolicy]: () => ({
        content: '',
        byPath: new Map(),
        groupTranslations
      })
    } as unknown as Nuxt;
    duxtRedirectTables(nuxt).sectionTargets = { '/old': '/guide' };
    const command =
      operation === 'inventory'
        ? { operation, plan: planned, parts }
        : { operation, plan: planned, part: 1, parts, output: root };
    setupSplitPrerender(
      nuxt,
      command as Parameters<typeof setupSplitPrerender>[1],
      operation === 'inventory'
        ? undefined
        : readJson(join(planned, 'plan.json')),
      operation === 'inventory' ? planned : join(root, 'result'),
      join(root, 'staging'),
      stopped
    );
    // Names the inputs of the build, which several shards have to share.
    if (parts > 1) await hooks.get('modules:before')!();
    await hooks.get('nitro:build:before')?.();
    type Handler = (event: { name: string; args: unknown[] }) => void;
    const before: Handler[] = [];
    const after: Handler[] = [];
    const call = (handlers: Handler[], name: string, ...args: unknown[]) =>
      handlers.forEach((handler) => handler({ name, args }));
    const prerender = {
      crawlLinks: true,
      ignore: [...siteIgnore] as (string | RegExp | Ignore)[],
      concurrency: 1
    };
    hooks.get('nitro:init')!({
      hooks: {
        hook: () => {},
        beforeEach: (handler: Handler) => before.push(handler),
        afterEach: (handler: Handler) => after.push(handler)
      },
      options: {
        static: true,
        preset: 'static',
        output: { publicDir: join(root, 'public') },
        prerender,
        publicAssets: [],
        routeRules: {}
      }
    });
    const seeds = new Set(['/llms.txt', '/rss.xml', '/old', '/declared']);
    return {
      add: () => {
        clock.mockReturnValue(1_000);
        hooks.get('build:before')!();
        clock.mockReturnValue(31_400.4);
        call(after, 'prerender:routes', seeds);
      },
      write: () => {
        clock.mockReturnValue(95_000);
        mkdirSync(join(root, 'public'));
        mkdirSync(join(root, 'staging/registered-routes'), { recursive: true });
        writeFileSync(join(root, 'staging/registered-routes/renderers'), '0');
        writeFileSync(join(root, 'staging/registered-routes/0.json'), '[]');
        const { routes } = readJson(join(planned, 'plan.json'));
        call(before, 'prerender:done', {
          prerenderedRoutes: routes.map(({ path }, index) => {
            writeFileSync(join(root, 'public', `${index}.txt`), path);
            return {
              route: path,
              fileName: `/${index}.txt`,
              contentType: 'text/plain',
              generateTimeMS: 7
            };
          }),
          failedRoutes: []
        });
      },
      // Every request as Nitro makes it, with the site's own hooks between
      // what the shard does before and after them.
      read: async (hook: (page: RenderedPage) => void) => {
        mkdirSync(join(root, 'public'));
        mkdirSync(join(root, 'staging/registered-routes'), { recursive: true });
        writeFileSync(join(root, 'staging/registered-routes/renderers'), '0');
        writeFileSync(join(root, 'staging/registered-routes/0.json'), '[]');
        const pages: RenderedPage[] = [];
        for (const route of seeds) {
          const page: RenderedPage = {
            route,
            fileName: `/${pages.length}.html`,
            contentType: 'text/html',
            contents: `<html><a href="/">Home</a>${route}</html>`
          };
          call(before, 'prerender:generate', page, {});
          const known = page.duxtAnalysis;
          if (known) known.links = await extractPayload(page.contents);
          await readSitemapEntry(page);
          hook(page);
          call(after, 'prerender:generate', page, {});
          writeFileSync(join(root, 'public', page.fileName), page.contents);
          pages.push(page);
        }
        call(before, 'prerender:done', {
          prerenderedRoutes: pages,
          failedRoutes: []
        });
      },
      seeds,
      follows: (path: string) =>
        !prerender.ignore.some(
          (rule) => typeof rule === 'function' && rule(path)
        )
    };
  };

  const stopped = new Error('stopped');
  expect((await start('inventory')).add).toThrow(stopped);
  const shard = await start('render');
  shard.add();
  return {
    requested: [...shard.seeds].toSorted(),
    follows: shard.follows,
    analysis: async (hook: (page: RenderedPage) => void = () => {}) => {
      await expect(shard.read(hook)).rejects.toThrow(stopped);
      const file = join(root, 'result/.duxt-page-analysis.jsonl');
      const lines = readFileSync(file, 'utf8').trim().split('\n');
      return Object.fromEntries(
        lines.map((line) => {
          const [route, , value] = JSON.parse(line) as [string, string, object];
          return [route, value];
        })
      ) as Record<string, object | undefined>;
    },
    part: () => {
      expect(shard.write).toThrow(stopped);
      return JSON.parse(readFileSync(join(root, 'result/part.json'), 'utf8'));
    }
  };
}

const files = [
  '/de-DE/news/first.md',
  '/guide.md',
  '/.md',
  '/llms.txt',
  '/news/first.md',
  '/rss.xml',
  '/v1.2.md'
];

it.each([false, true])(
  'assigns the first shard from a weighted inventory with translation grouping %s',
  async (groupTranslations) => {
    const history = join(root, 'history.json');
    writeFileSync(
      history,
      JSON.stringify({
        preset: 'static',
        routes: [
          ['/', 10],
          ['/de-DE', 20],
          ['/guide', 15]
        ]
      })
    );
    vi.stubEnv('DUXT_PRERENDER_RENDER_HISTORY', history);
    const { requested } = await render(
      { strategy: 'prefix_except_default' },
      [],
      2,
      groupTranslations
    );
    const { routes } = readJson(join(root, 'plan/plan.json'));
    const home = routes.find(({ path }) => path === '/')!;
    const translated = routes.find(({ path }) => path === '/de-DE')!;
    expect(home).toMatchObject({ cost: 10, owner: 1 });
    expect(translated).toMatchObject({
      cost: 20,
      owner: groupTranslations ? 1 : 2
    });
    const markdown = routes.findIndex(({ path }) => path === '/v1.2.md');
    expect(markdown).toBeGreaterThan(0);
    expect(routes.indexOf(translated)).toBeGreaterThan(markdown);
    expect(requested.includes('/de-DE')).toBe(groupTranslations);
    expect(requested).toContain('/guide');
    expect(requested.includes('/de-DE/guide')).toBe(groupTranslations);
    expect(requested.includes('/de-DE/guide.md')).toBe(groupTranslations);
  }
);

it('requests the pages of a site with trailing slashes with one', async () => {
  const { requested } = await render({ trailingSlash: true });

  expect(requested).toEqual(
    [
      ...files,
      '/',
      '/about/',
      '/guide/',
      '/news/first/',
      '/v1.2/',
      // The feed links a translation without a slash.
      '/de-DE/news/first',
      '/declared',
      '/old'
    ].toSorted()
  );
});

it('requests every page of another site without one', async () => {
  const { requested } = await render({});

  expect(requested).toEqual(
    [
      ...files,
      '/',
      '/about',
      '/guide',
      '/news/first',
      '/v1.2',
      '/de-DE/news/first',
      '/declared',
      '/old'
    ].toSorted()
  );
});

it.each([
  { trailingSlash: true, page: '/guide/', other: '/guide' },
  { trailingSlash: false, page: '/guide', other: '/guide/' }
])(
  'follows a link to $page alone with trailingSlash $trailingSlash',
  async ({ trailingSlash, page, other }) => {
    const { follows } = await render({ trailingSlash });

    expect(follows(page)).toBe(true);
    expect(follows(other)).toBe(false);
    expect(follows('/')).toBe(true);
    expect(follows('/de-DE/news/first')).toBe(true);
    expect(follows('/de-DE/news/first/')).toBe(false);
    expect(follows('/guide.md')).toBe(true);
    expect(follows('/guide/_payload.json')).toBe(true);
    expect(follows('/_nuxt/entry.js')).toBe(true);
    // Outside the plan: probed, so that the shard can name it.
    expect(follows('/unplanned')).toBe(true);
    expect(follows('/unplanned/')).toBe(true);
  }
);

it('requests a page without a slash where the site ignores the other spelling', async () => {
  const { requested } = await render({ trailingSlash: true }, ['/guide/']);

  expect(requested).toContain('/guide');
  expect(requested).not.toContain('/guide/');
  expect(requested).toContain('/about/');
});

it('writes down what the build before the first page took', async () => {
  const { part } = await render({});

  const { buildMs, routes } = part();
  expect(buildMs).toBe(30_400);
  expect(routes[0].renderMs).toBe(7);
});

it.each([true, false])(
  'hands assembly the sitemap entry of a page both name alike with trailingSlash %s',
  async (trailingSlash) => {
    const { analysis } = await render({ trailingSlash }, [], 2);
    const pages = await analysis();

    expect(pages['/']).toHaveProperty('sitemap', { loc: '/' });
    expect(pages['/about']).toHaveProperty(['links', 'links', 0, 'link'], '/');
    // The shard requested `/about/`, and assembly names the page `/about`.
    if (trailingSlash) expect(pages['/about']).not.toHaveProperty('sitemap');
    else expect(pages['/about']).toHaveProperty('sitemap', { loc: '/about' });
  }
);

it('hands over no analysis of rewritten HTML or of what JSON would change', async () => {
  const { analysis } = await render({}, [], 2);
  const pages = await analysis((page) => {
    if (page.route === '/guide') page.contents += '<!-- rewritten -->';
    if (page.route === '/about')
      page.duxtAnalysis!.sitemap = { loc: page.route, lastmod: new Date(0) };
    // The hook runs in assembly as well, on an entry of its own.
    if (page.route === '/') page._sitemap!.loc = '/home';
  });

  expect(pages).toHaveProperty(['/', 'sitemap'], { loc: '/' });
  expect(pages).not.toHaveProperty(['/guide']);
  expect(pages).not.toHaveProperty(['/about']);
});
