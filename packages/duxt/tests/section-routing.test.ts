import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Nuxt } from '@nuxt/schema';
import redirects, { duxtRedirectTables } from '../modules/redirects';
import { duxtReport } from '../build/cli/report';
import { emitDuxtSearchRecords } from '../modules/search-records';
import { duxtManifest } from '../build/sections/sections-resolve';
import type { CachedPage } from '../build/content/content-cache';

const input = vi.hoisted(() => ({
  pages: [] as CachedPage[],
  translated: false,
  locales: ['en-GB', 'de-DE'],
  runtimeConfig: {} as { duxt?: { fallbackLocale: string } },
  strategy: 'prefix_except_default'
}));
vi.mock('../build/content/content-cache', () => ({
  contentCacheFile: (root: string) => root,
  readContentCacheAt: () => input.pages,
  readContentCache: () => input.pages
}));
vi.mock('../build/config/duxt-app-config', () => {
  const config = () => ({
    health: false,
    locales: input.locales,
    sources: [fixtureSource()]
  });
  return { readDuxtBuildConfig: config, readDuxtSiteBuildConfig: config };
});
vi.mock('nuxt/kit', () => ({
  tryResolveModule: async () => undefined,
  importModule: async () => ({
    loadOptions: async (config: object) => config,
    scanServerRoutes: async () => []
  })
}));

function page(
  path: string,
  stem: string,
  metadata: Record<string, unknown> = {}
) {
  return {
    path,
    collection: 'docs',
    file: `docs/${stem}.md`,
    content: { stem, title: path, ...metadata }
  } satisfies CachedPage;
}

function fixtureSource() {
  return {
    path: 'docs',
    ...(input.translated
      ? {
          locales: input.locales.map((code) => (code === 'de-DE' ? 'de' : code))
        }
      : {})
  };
}

async function configure(
  pages: CachedPage[],
  routeRules: Record<string, unknown> = {},
  translated = false,
  staticOutput = true
) {
  input.pages = pages;
  input.translated = translated;
  const hooks = new Map<string, (config: object) => Promise<void>>();
  const nuxt = {
    options: {
      rootDir: '/fixture',
      _layers: [
        { config: { rootDir: '/fixture', i18n: { locales: input.locales } } }
      ],
      build: { templates: [] },
      runtimeConfig: input.runtimeConfig,
      appConfig: {
        duxt: {
          resolvedSources: duxtManifest([fixtureSource()], {
            defaultLocale: input.locales[0]
          })
        }
      },
      serverHandlers: [{ route: '/reserved', handler: 'reserved.ts' }],
      i18n: {
        defaultLocale: input.locales[0],
        strategy: input.strategy,
        locales: input.locales
      }
    },
    callHook: vi.fn(),
    hooks: {},
    hook: (name: string, handler: (config: object) => Promise<void>) =>
      hooks.set(name, handler)
  } as unknown as Nuxt;
  const nitro = { routeRules };
  redirects({}, nuxt);
  await hooks.get('nitro:config')!(nitro);
  const prerenderHooks = new Map<string, (route: object) => void>();
  await hooks.get('nitro:init')!({
    options: { ...nitro, static: staticOutput, scanDirs: [] },
    hooks: {
      hook: (name: string, handler: (route: object) => void) =>
        prerenderHooks.set(name, handler)
    }
  });
  return {
    nuxt,
    nitro,
    hooks,
    prerenderHooks,
    tables: duxtRedirectTables(nuxt)
  };
}

it('ships the authored redirect for a section root and records its ownership', async () => {
  const { nitro, tables } = await configure([
    page('/guides/start', '1.guides/1.start'),
    page('/guides/migrate', '1.guides/2.migrate', { redirectFrom: ['/guides'] })
  ]);

  expect(nitro.routeRules).toHaveProperty(
    '/guides.redirect.to',
    '/guides/migrate'
  );
  expect(tables.redirects).toContain('/guides');
  expect(tables.sectionTargets['/guides']).toBe('/guides/migrate');
});

it('frees the parsed pages while Nitro still holds its config', async () => {
  let body: WeakRef<object>;
  const run = async () => {
    const parsed = page('/guides/start', '1.guides/1.start', {
      redirectFrom: ['/old'],
      body: {}
    });
    body = new WeakRef(parsed.content.body as object);
    return configure([parsed]);
  };
  const { nitro, tables } = await run();
  input.pages = [];
  setFlagsFromString('--expose-gc');
  const gc = runInNewContext('gc') as () => void;
  // A WeakRef keeps its target until the current job ends.
  await new Promise((resolve) => setTimeout(resolve));
  gc();

  expect(body!.deref()).toBeUndefined();
  expect(nitro).toHaveProperty('virtual');
  expect(tables.redirects).toContain('/old');
});

it('preserves search records where a handler or a configured rule owns a section root', async () => {
  const overview = { rawbody: '::page-cards\n::' };
  const { nuxt, hooks, tables } = await configure(
    ['reserved', 'claimed', 'automatic'].flatMap((slug) => [
      page(`/${slug}`, `${slug}/index`, overview),
      page(`/${slug}/start`, `${slug}/1.start`)
    ]),
    { '/claimed': { redirect: { to: '/somewhere' } } }
  );
  expect(tables.sectionTargets['/reserved']).toBeUndefined();
  expect(tables.sectionTargets['/claimed']).toBeUndefined();
  expect(tables.sectionTargets['/automatic']).toBe('/automatic/start');

  await emitDuxtSearchRecords(nuxt);
  const records = vi.mocked(nuxt.callHook).mock.calls.at(-1)?.[1] as {
    url: string;
  }[];
  expect(records.map(({ url }) => url)).toEqual([
    '/automatic/start',
    '/claimed',
    '/claimed/start',
    '/reserved',
    '/reserved/start'
  ]);

  const root = mkdtempSync(join(tmpdir(), 'duxt-section-routing-'));
  try {
    nuxt.options.rootDir = root;
    await hooks.get('build:done')!({});
    const report = await duxtReport({ rootDir: root });
    expect(report.pages?.map(({ path }) => path)).toEqual([
      '/reserved',
      '/reserved/start',
      '/claimed',
      '/claimed/start',
      '/automatic/start'
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('redirects an overview while serving and indexing the translated index article', async () => {
  const overview = page('/guides', '1.guides/index', {
    rawbody: '::page-cards\n::'
  });
  const { nuxt, nitro } = await configure(
    [
      overview,
      page('/guides/start', '1.guides/1.start'),
      {
        ...overview,
        collection: 'docs_de',
        content: {
          ...overview.content,
          title: 'Anleitungen',
          rawbody: 'Ein eigener Artikel.'
        }
      }
    ],
    {},
    true
  );

  expect(nitro.routeRules).toHaveProperty(
    '/guides.redirect.to',
    '/guides/start'
  );
  expect(nitro.routeRules).not.toHaveProperty('/de-DE/guides');
  await emitDuxtSearchRecords(nuxt);
  const records = vi.mocked(nuxt.callHook).mock.calls.at(-1)?.[1] as {
    url: string;
    title: string;
  }[];
  expect(records).toContainEqual(
    expect.objectContaining({ url: '/de-DE/guides', title: 'Anleitungen' })
  );
});

describe('a site that serves both Chinese scripts', () => {
  const site = { ...input };
  afterEach(() => Object.assign(input, site));

  const overview = page('/guides', '1.guides/index', {
    rawbody: '::page-cards\n::'
  });
  const english = {
    ...overview,
    collection: 'docs_en_GB',
    content: { ...overview.content, rawbody: 'An actual article.' }
  };
  const pages = [overview, english, page('/guides/start', '1.guides/1.start')];

  it.each([
    ['en-GB', false],
    ['zh-CN', true]
  ])(
    'redirects by the fallback the page uses, %s',
    async (fallbackLocale, redirected) => {
      input.locales = ['zh-CN', 'zh-TW', 'en-GB', 'fr-FR'];
      input.runtimeConfig = { duxt: { fallbackLocale } };
      const { tables } = await configure(pages, {}, true);

      expect(tables.sectionTargets['/guides']).toBe('/guides/start');
      // Never by way of the other script, whatever is configured.
      expect(tables.sectionTargets).not.toHaveProperty('/zh-TW/guides');
      expect(tables.sectionTargets).not.toHaveProperty('/en-GB/guides');
      expect('/fr-FR/guides' in tables.sectionTargets).toBe(redirected);
    }
  );

  it('redirects an address without a prefix only where every reader is', async () => {
    input.locales = ['zh-CN', 'zh-TW', 'en-GB'];
    input.runtimeConfig = { duxt: { fallbackLocale: 'en-GB' } };
    input.strategy = 'no_prefix';

    expect(
      (await configure(pages, {}, true)).tables.sectionTargets
    ).not.toHaveProperty('/guides');
    expect(
      (await configure([overview, pages[2]!], {}, true)).tables.sectionTargets
    ).toHaveProperty('/guides', '/guides/start');
  });
});

it.each([true, false])(
  'schedules unlinked redirect sources only for static output (%s)',
  async (staticOutput) => {
    const siteRedirect = { redirect: { to: '/guides/start' } };
    const { nitro, prerenderHooks } = await configure(
      [
        page('/guides/start', '1.guides/1.start', {
          redirectFrom: [
            '/old-start',
            '/claimed',
            '/replaced',
            '/wild/**',
            '/:id'
          ]
        })
      ],
      {
        '/claimed': siteRedirect,
        '/de-DE/claimed': { prerender: false }
      },
      false,
      staticOutput
    );
    expect(nitro.routeRules).toHaveProperty(
      '/old-start.redirect.to',
      '/guides/start'
    );
    nitro.routeRules['/replaced'] = { redirect: { to: '/site-choice' } };
    nitro.routeRules['/de-DE/replaced'] = { headers: { 'x-site': 'own' } };

    const routes = new Set(['/']);
    prerenderHooks.get('prerender:routes')?.(routes);

    expect([...routes].sort()).toEqual(
      staticOutput
        ? [
            '/',
            '/de-DE/guides',
            '/de-DE/guides/start',
            '/de-DE/old-start',
            '/guides',
            '/guides/start',
            '/old-start'
          ]
        : ['/']
    );
  }
);

it('preserves the query and fragment on a static section redirect', async () => {
  const { prerenderHooks } = await configure([
    page('/guides/start', '1.guides/1.start')
  ]);
  const route = {
    route: '/guides/',
    contents:
      '<!DOCTYPE html><html><head><meta http-equiv="refresh" content="0; url=/guides/start"></head></html>'
  };
  prerenderHooks.get('prerender:generate')?.(route);

  expect(route.contents).toContain(
    'http-equiv="refresh" content="0; url=/guides/start"'
  );
  const script = new JSDOM(route.contents).window.document.querySelector(
    'script'
  )?.textContent;
  expect(script).toBeDefined();
  const replace = vi.fn();
  runInNewContext(script!, {
    location: { search: '?from=nav&tag=one&tag=two', hash: '#setup', replace }
  });
  expect(replace).toHaveBeenCalledWith(
    '/guides/start?from=nav&tag=one&tag=two#setup'
  );
});
