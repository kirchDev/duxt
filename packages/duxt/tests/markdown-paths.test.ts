import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { duxtManifest } from '../build/sections/sections-resolve';
import { duxtMarkdownPaths } from '../server/utils/llms-pages';

const redirects = vi.hoisted(() => ({
  sectionTargets: {} as Record<string, string>
}));
vi.mock('#duxt/redirects', () => ({ default: redirects }));

interface Row {
  path: string;
  rawbody?: string;
  search?: boolean;
}

const database = vi.hoisted(() => ({
  pages: {} as Record<string, Row[]>,
  selections: [] as { name: string; fields: string[] }[]
}));
vi.mock('@nuxt/content/nitro', () => ({
  queryCollection: (_event: unknown, name: string) => {
    let rows = database.pages[name] ?? [];
    return {
      select(...fields: string[]) {
        database.selections.push({ name, fields });
        return this;
      },
      where(field: keyof Row, operator: string, value: unknown) {
        if (operator !== '<>') throw new Error(`unexpected ${operator}`);
        // SQL: NULL <> '' is not true, so a missing body is left out too.
        rows = rows.filter(
          (row) => row[field] !== undefined && row[field] !== value
        );
        return this;
      },
      async all() {
        return rows;
      }
    };
  }
}));

let i18n: { locales: string[]; defaultLocale: string };
let i18nStrategy: string;
const event = {
  context: {
    nuxtI18n: { vueI18nOptions: { fallbackLocale: 'en' as string | string[] } }
  }
};

/** Two versions; only the default one is translated. */
const versioned = () =>
  duxtManifest(
    [
      {
        repo: 'acme/docs',
        path: 'docs',
        refs: [
          { branch: 'main', default: true, locales: ['en', 'de'] },
          { branch: 'v1' }
        ]
      }
    ],
    { defaultLocale: 'en' }
  );

beforeEach(() => {
  i18n = {
    locales: ['en-GB', 'de-DE'],
    defaultLocale: 'en-GB'
  };
  i18nStrategy = 'prefix_except_default';
  vi.stubGlobal('useRuntimeConfig', () => ({
    public: { i18n },
    duxt: { i18nStrategy }
  }));
  redirects.sectionTargets = {};
  database.pages = {};
  database.selections = [];
});
afterEach(() => vi.unstubAllGlobals());

const paths = (sources = versioned()) =>
  duxtMarkdownPaths(event as never, sources);

it('lists every version, the older ones under their prefix', async () => {
  database.pages.docs = [{ path: '/guide', rawbody: 'Current' }];
  database.pages.docs_v1 = [{ path: '/v1/guide', rawbody: 'Older' }];

  expect(await paths()).toEqual(
    expect.arrayContaining(['/guide.md', '/v1/guide.md'])
  );
});

it('lists a page under each locale that serves it, translated or not', async () => {
  database.pages.docs = [
    { path: '/guide', rawbody: 'Guide' },
    { path: '/english-only', rawbody: 'English' }
  ];
  database.pages.docs_de = [{ path: '/guide', rawbody: 'Anleitung' }];
  database.pages.docs_v1 = [{ path: '/v1/guide', rawbody: 'Older' }];

  expect(await paths()).toEqual([
    '/de-DE/english-only.md',
    '/de-DE/guide.md',
    '/de-DE/v1/guide.md',
    '/english-only.md',
    '/guide.md',
    '/v1/guide.md'
  ]);
});

it('keeps a page that opted out of search: its URL still serves Markdown', async () => {
  database.pages.docs = [{ path: '/legal', rawbody: 'Hidden', search: false }];

  expect(await paths()).toContain('/legal.md');
});

it('leaves out what serves no Markdown', async () => {
  database.pages.docs = [
    { path: '/guide', rawbody: 'Guide' },
    { path: '/guide/.navigation', rawbody: 'title: Guide' },
    { path: '/generated' },
    { path: '/empty', rawbody: '' }
  ];

  expect(await paths()).toEqual(['/de-DE/guide.md', '/guide.md']);
});

it('follows the page a URL serves: an empty translation hides the original', async () => {
  database.pages.docs = [
    { path: '/guide', rawbody: 'Guide' },
    { path: '/changes', rawbody: 'Changes' }
  ];
  database.pages.docs_de = [{ path: '/changes', rawbody: '' }];

  expect(await paths()).toEqual([
    '/changes.md',
    '/de-DE/guide.md',
    '/guide.md'
  ]);
});

it('never loads a page body to decide', async () => {
  database.pages.docs = [{ path: '/guide', rawbody: 'Guide' }];

  await paths();

  expect(database.selections.length).toBeGreaterThan(0);
  for (const { fields } of database.selections)
    expect(fields).not.toContain('rawbody');
});

it('writes the root as the URL the page links', async () => {
  database.pages.docs = [{ path: '/', rawbody: 'Home' }];

  expect(await paths()).toEqual(['/.md', '/de-DE.md']);
});

it.each([
  ['no_prefix', ['/guide.md']],
  ['prefix', ['/de-DE/guide.md', '/en-GB/guide.md']],
  ['prefix_except_default', ['/de-DE/guide.md', '/guide.md']],
  ['prefix_and_default', ['/de-DE/guide.md', '/en-GB/guide.md', '/guide.md']]
])('follows the %s locale strategy', async (strategy, expected) => {
  i18nStrategy = strategy;
  database.pages.docs = [{ path: '/guide', rawbody: 'Guide' }];

  expect(await paths()).toEqual(expected);
});

it.each([
  ['zh-CN', 'zh-TW'],
  ['zh-TW', 'zh-CN']
])(
  'writes a file per reader on a site in %s that has one address for all',
  async (original, reader) => {
    i18nStrategy = 'no_prefix';
    i18n = { locales: [original, reader], defaultLocale: original };
    const sources = duxtManifest(
      [{ path: 'docs', locales: [original, reader] }],
      { defaultLocale: original }
    );
    const collection = (locale: string) =>
      sources.find((source) => source.locale === locale)!.collection;
    database.pages[collection(original)] = [
      { path: '/guide', rawbody: 'Original' },
      { path: '/overview', rawbody: 'Redirects for every reader' }
    ];
    database.pages[collection(reader)] = [
      { path: '/guide', rawbody: 'Translation' },
      { path: '/only', rawbody: 'Never an original' }
    ];
    redirects.sectionTargets = { '/overview': '/guide' };

    expect(await paths(sources)).toEqual([
      '/guide.md',
      `/${reader}/guide.md`,
      `/${reader}/only.md`
    ]);
  }
);

it('reads the bare `docs` collection where the site declares no source', async () => {
  i18n.locales = ['en-GB'];
  database.pages.docs = [{ path: '/guide', rawbody: 'Guide' }];

  expect(await paths([])).toEqual(['/guide.md']);
});
