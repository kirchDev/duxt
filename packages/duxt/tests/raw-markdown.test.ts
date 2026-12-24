import { beforeEach, expect, it, vi } from 'vitest';
import { resolveSources } from '../build/sources/sources-resolve';

const database = vi.hoisted(
  () => new Map<string, Record<string, { rawbody: string }>>()
);
const setHeader = vi.hoisted(() => vi.fn());
const redirectTables = vi.hoisted(() => ({
  health: [] as string[],
  sectionTargets: {} as Record<string, string>
}));
vi.mock('#duxt/redirects', () => ({ default: redirectTables }));

vi.mock('h3', () => ({
  defineEventHandler: (handler: unknown) => handler,
  setHeader
}));

vi.mock('@nuxt/content/nitro', () => ({
  queryCollection: (_event: unknown, collection: string) => ({
    path: (path: string) => ({
      select: () => ({ first: async () => database.get(collection)?.[path] })
    })
  })
}));

const runtime = {
  public: {
    i18n: { defaultLocale: 'en-GB', locales: ['en-GB', { code: 'de-DE' }] }
  },
  duxt: {} as { fallbackLocale?: string | string[] }
};
const config = {
  duxt: {
    resolvedSources: resolveSources([{ locales: ['en', 'de'] }], {
      defaultLocale: 'en'
    })
  }
};
vi.stubGlobal('useAppConfig', () => config);
vi.stubGlobal('useRuntimeConfig', () => runtime);
const { default: handler } = await import('../server/middleware/raw-markdown');
/** The fallback is the build's: such a request renders no page. */
const request = (path: string, fallbackLocale?: string | string[]) => {
  runtime.duxt = { fallbackLocale };
  return handler({ path, context: {} } as never);
};

beforeEach(() => {
  redirectTables.health = [];
  redirectTables.sectionTargets = {};
  database.clear();
  vi.clearAllMocks();
  runtime.public.i18n.locales = ['en-GB', { code: 'de-DE' }];
  config.duxt.resolvedSources = resolveSources([{ locales: ['en', 'de'] }], {
    defaultLocale: 'en'
  });
  runtime.public.i18n.defaultLocale = 'en-GB';
  database.set('docs', {
    '/getting-started': { rawbody: 'duxt is a Nuxt layer.' }
  });
  database.set('docs_de', {
    '/getting-started': { rawbody: 'duxt ist eine Nuxt-Ebene.' }
  });
});

it('leaves a configured health path to its server handler', async () => {
  redirectTables.health = ['/getting-started.md'];
  expect(await request('/getting-started.md?verbose')).toBeUndefined();
  expect(setHeader).not.toHaveBeenCalled();
});

it('serves the German collection for a regional Markdown URL', async () => {
  expect(await request('/de-DE/getting-started.md')).toBe(
    'duxt ist eine Nuxt-Ebene.'
  );
});

it('uses the configured default locale for an unprefixed URL', async () => {
  runtime.public.i18n.defaultLocale = 'de-DE';
  expect(await request('/getting-started.md')).toBe(
    'duxt ist eine Nuxt-Ebene.'
  );
});

it('ignores query strings and preserves the Markdown response contract', async () => {
  database.set('docs_de', {
    '/getting-started': {
      rawbody: '---\ntitle: Einstieg\n---\n\nduxt ist eine Nuxt-Ebene.\n'
    }
  });
  expect(await request('/de-DE/getting-started.md?download=true')).toBe(
    'duxt ist eine Nuxt-Ebene.'
  );
  expect(setHeader).toHaveBeenCalledWith(
    expect.anything(),
    'content-type',
    'text/markdown; charset=utf-8'
  );
});

it('falls back for a missing translation within the selected version only', async () => {
  config.duxt.resolvedSources = resolveSources(
    [
      {
        repo: 'acme/app',
        slug: 'app',
        refs: ['v2', 'v1'],
        locales: ['en', 'de']
      }
    ],
    { defaultLocale: 'en', defaultRef: 'v2' }
  );
  const old = config.duxt.resolvedSources.find(
    (source) => source.prefix === '/app/v1' && source.isDefaultLocale
  )!;
  database.set(old.collection, {
    '/app/v1/guide': { rawbody: 'Version one original.' }
  });
  expect(await request('/de-DE/app/v1/guide.md')).toBe('Version one original.');
  database.delete(old.collection);
  for (const source of config.duxt.resolvedSources.filter(
    (source) => source.prefix !== '/app/v1'
  )) {
    database.set(source.collection, {
      '/app/v1/guide': { rawbody: 'Wrong version.' }
    });
  }
  expect(await request('/de-DE/app/v1/guide.md')).toBeUndefined();
});

it('uses the configured fallback before the original', async () => {
  config.duxt.resolvedSources = resolveSources([{ locales: ['de', 'en-GB'] }], {
    defaultLocale: 'de'
  });
  database.set('docs', { '/getting-started': { rawbody: 'German original.' } });
  const fallback = config.duxt.resolvedSources.find(
    (source) => source.locale === 'en-GB'
  )!;
  database.set(fallback.collection, {
    '/getting-started': { rawbody: 'English fallback.' }
  });
  runtime.public.i18n.locales.push('fr-FR', 'zh-CN');
  expect(await request('/fr-FR/getting-started.md', 'en-GB')).toBe(
    'English fallback.'
  );
});

it('keeps one-source sites working and leaves absent pages to the app 404', async () => {
  config.duxt.resolvedSources = resolveSources([{}]);
  expect(await request('/getting-started.md')).toBe('duxt is a Nuxt layer.');
  expect(await request('/de-DE/missing.md')).toBeUndefined();
  expect(await request('/getting-started')).toBeUndefined();
});

it.each([
  ['zh-TW', 'zh'],
  ['zh-TW', 'zh-CN'],
  ['zh-CN', 'zh-TW']
])(
  'serves %s no Markdown written in %s but the original',
  async (reader, other) => {
    runtime.public.i18n.locales = ['en-GB', 'zh-CN', 'zh-TW'];
    const publish = (locales: string[]) => {
      database.clear();
      config.duxt.resolvedSources = resolveSources([{ locales }], {
        defaultLocale: locales[0]
      });
      for (const source of config.duxt.resolvedSources)
        database.set(source.collection, {
          '/guide': { rawbody: `Written in ${source.locale}.` }
        });
    };

    publish(['en-GB', other]);
    for (const fallback of ['en-GB', other, [other, 'en-GB']])
      expect(await request(`/${reader}/guide.md`, fallback)).toBe(
        'Written in en-GB.'
      );

    publish([other]);
    expect(await request(`/${reader}/guide.md`)).toBe(`Written in ${other}.`);
  }
);

it.each([
  ['zh-TW', undefined],
  ['fr-FR', 'The list the address used to have.']
])(
  'answers for an address that redirects on a site with %s: %s',
  async (code, expected) => {
    runtime.public.i18n.locales = ['en-GB', code];
    redirectTables.sectionTargets = { [`/${code}/topic`]: '/topic/first' };
    database.set('docs', {
      '/topic': { rawbody: 'The list the address used to have.' }
    });
    expect(await request(`/${code}/topic.md`)).toBe(expected);
  }
);
