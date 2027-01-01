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
  snapshotParseCache: () => {},
  readContentCache: () => cache.pages
}));
vi.mock('../build/prerender/inputs', async (original) => ({
  ...(await original<object>()),
  captureClient: async () => 'client',
  restoreClient: () => {}
}));
vi.mock('../build/prerender/source-snapshot', () => ({
  writeSourceSnapshotTags: () => {}
}));

const sources = duxtManifest([{ path: 'docs', locales: ['en-GB', 'de-DE'] }], {
  defaultLocale: 'en-GB'
});

type Ignore = (path: string) => boolean;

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
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

/**
 * What the single shard of the site asks Nitro for, which links it takes, and
 * what it writes down once its pages are there.
 */
async function render(
  i18nOptions: { trailingSlash?: boolean },
  siteIgnore: (string | RegExp)[] = []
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
        runtimeConfig: {},
        nitro: {},
        i18n
      },
      apps: { default: { pages: [{ path: '/about' }] } },
      hook: (name: string, handler: () => unknown) => hooks.set(name, handler)
    } as unknown as Nuxt;
    duxtRedirectTables(nuxt).sectionTargets = { '/old': '/guide' };
    const command =
      operation === 'inventory'
        ? { operation, plan: planned, parts: 1 }
        : { operation, plan: planned, part: 1, parts: 1, output: root };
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
    await hooks.get('nitro:build:before')?.();
    let routesAdded!: (event: { name: string; args: unknown[] }) => void;
    let pagesWritten!: typeof routesAdded;
    const prerender = {
      crawlLinks: true,
      ignore: [...siteIgnore] as (string | RegExp | Ignore)[],
      concurrency: 1
    };
    hooks.get('nitro:init')!({
      hooks: {
        hook: () => {},
        beforeEach: (handler: typeof routesAdded) => (pagesWritten = handler),
        afterEach: (handler: typeof routesAdded) => (routesAdded ??= handler)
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
        routesAdded({ name: 'prerender:routes', args: [seeds] });
      },
      write: () => {
        clock.mockReturnValue(95_000);
        mkdirSync(join(root, 'public'));
        mkdirSync(join(root, 'staging/registered-routes'), { recursive: true });
        writeFileSync(join(root, 'staging/registered-routes/renderers'), '0');
        writeFileSync(join(root, 'staging/registered-routes/0.json'), '[]');
        const { routes } = readJson(join(planned, 'plan.json'));
        pagesWritten({
          name: 'prerender:done',
          args: [
            {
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
            }
          ]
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
