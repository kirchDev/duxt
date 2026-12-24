import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { duxtManifest } from '../build/sections/sections-resolve';

const database = vi.hoisted(() => ({
  pages: {} as Record<
    string,
    {
      path: string;
      title: string;
      description?: string;
      rawbody?: string;
      search?: boolean;
    }[]
  >,
  selections: [] as { name: string; fields: string[] }[]
}));
const redirects = vi.hoisted(() => ({
  sectionTargets: {} as Record<string, string>
}));
vi.mock('#duxt/redirects', () => ({ default: redirects }));
vi.mock('@nuxt/content/nitro', () => ({
  queryCollection: (_event: unknown, name: string) => {
    let rows = database.pages[name] ?? [];
    return {
      select(...fields: string[]) {
        database.selections.push({ name, fields });
        return this;
      },
      where(field: 'rawbody', operator: '<>', value: string) {
        if (operator !== '<>') throw new Error(`unexpected ${operator}`);
        rows = rows.filter((row) => row[field] != null && row[field] !== value);
        return this;
      },
      async all() {
        return rows;
      }
    };
  }
}));

let sources = duxtManifest([{ path: 'docs', locales: ['en', 'de'] }], {
  defaultLocale: 'en'
});
let i18n = {
  locales: ['en-GB', 'de-DE'],
  defaultLocale: 'en-GB'
};
let i18nStrategy = 'prefix_except_default';
// What the build read, on a site that serves Chinese. A request for an export
// renders no page, so nothing of i18n's is on the event.
let fallbackLocale: string | string[] | undefined;
const event = { context: {} };

beforeEach(() => {
  vi.stubGlobal('defineEventHandler', (handler: unknown) => handler);
  vi.stubGlobal('useAppConfig', () => ({
    duxt: { title: 'Test docs', resolvedSources: sources }
  }));
  vi.stubGlobal('useRuntimeConfig', () => ({
    public: { i18n },
    duxt: { i18nStrategy, fallbackLocale }
  }));
  vi.stubGlobal(
    'getRequestURL',
    () => new URL('https://docs.example/llms.txt')
  );
  vi.stubGlobal('setHeader', vi.fn());
  vi.stubGlobal('getSiteConfig', () => ({}));
  database.pages = {};
  database.selections = [];
  fallbackLocale = undefined;
  redirects.sectionTargets = {};
  sources = duxtManifest([{ path: 'docs', locales: ['en', 'de'] }], {
    defaultLocale: 'en'
  });
  i18n = {
    locales: ['en-GB', 'de-DE'],
    defaultLocale: 'en-GB'
  };
  i18nStrategy = 'prefix_except_default';
});
afterEach(() => vi.unstubAllGlobals());

async function exportsText() {
  const { default: index } = await import('../server/routes/llms.txt.get');
  const { default: full } = await import('../server/routes/llms-full.txt.get');
  return {
    index: await index(event as never),
    full: await full(event as never)
  };
}

async function indexText() {
  const { default: index } = await import('../server/routes/llms.txt.get');
  return index(event as never);
}

it('does not load page bodies for the llms index', async () => {
  database.pages.docs = [
    { path: '/guide', title: 'Guide', rawbody: 'Only the full export needs me' }
  ];

  await indexText();

  expect(database.selections.length).toBeGreaterThan(0);
  for (const { fields } of database.selections) {
    expect(fields).not.toContain('rawbody');
  }
});

it('omits a Markdown link when an empty translation hides the original', async () => {
  database.pages.docs = [
    { path: '/guide', title: 'Guide', rawbody: 'Original guide' }
  ];
  database.pages.docs_de = [
    { path: '/guide', title: 'Anleitung', rawbody: '' }
  ];

  const index = await indexText();
  expect(index).toContain('[Guide](https://docs.example/guide.md)');
  expect(index).not.toContain('https://docs.example/de-DE/guide.md');
});

/**
 * `search: false` is one rule over four surfaces, and these two are the pair
 * that would drift apart unnoticed: nobody reads llms-full.txt to check whether
 * a page llms.txt omitted is in it anyway.
 */
it('omits a page that opted out of search from both exports', async () => {
  database.pages.docs = [
    { path: '/guide', title: 'Guide', rawbody: 'Findable' },
    { path: '/legal', title: 'Legal', rawbody: 'Hidden', search: false }
  ];

  const index = await indexText();
  const { default: full } = await import('../server/routes/llms-full.txt.get');
  const bodies = (await full(event as never)) as string;

  expect(index).toContain('/guide');
  expect(index).not.toContain('/legal');
  expect(bodies).toContain('Findable');
  expect(bodies).not.toContain('Hidden');
});

it('links translations to the represented public URL in both exports', async () => {
  database.pages.docs = [
    { path: '/getting-started', title: 'Introduction', rawbody: 'English body' }
  ];
  database.pages.docs_de = [
    { path: '/getting-started', title: 'Einführung', rawbody: 'Deutscher Text' }
  ];
  const text = await exportsText();
  expect(text.index).toContain(
    '[Einführung](https://docs.example/de-DE/getting-started.md)'
  );
  expect(
    text.index.match(/https:\/\/docs.example\/getting-started\.md/g)
  ).toHaveLength(1);
  expect(text.full).toContain(
    'Source: https://docs.example/de-DE/getting-started\n\nDeutscher Text'
  );
});

it('exports incomplete translations and regional aliases with their actual fallback body', async () => {
  sources = duxtManifest(
    [{ path: 'docs', locales: ['en', 'de', 'pt', 'it'] }],
    { defaultLocale: 'en' }
  );
  i18n.locales = ['en-GB', 'de-DE', 'pt-PT', 'pt-BR'];
  database.pages.docs = [
    { path: '/guide', title: 'Guide', rawbody: 'Original guide' }
  ];
  database.pages.docs_pt = [
    { path: '/guide', title: 'Guia', rawbody: 'Guia português' }
  ];
  database.pages.docs_it = [
    { path: '/unserved', title: 'Italian only', rawbody: 'Hidden' }
  ];
  const text = await exportsText();
  expect(text.index).toContain('[Guide](https://docs.example/de-DE/guide.md)');
  expect(text.full).toContain(
    'Source: https://docs.example/de-DE/guide\n\nOriginal guide'
  );
  for (const locale of ['pt-PT', 'pt-BR']) {
    expect(text.index).toContain(
      `[Guia](https://docs.example/${locale}/guide.md)`
    );
    expect(text.full).toContain(
      `Source: https://docs.example/${locale}/guide\n\nGuia português`
    );
  }
  expect(text.index).not.toContain('/unserved');
  expect(text.full).not.toContain('Hidden');
  expect(text.index.match(/https:\/\/docs.example/g)).toHaveLength(4);
});

it('exports only default-version Markdown twins, including their generated sections', async () => {
  sources = duxtManifest(
    [
      {
        repo: 'acme/docs',
        path: 'docs',
        locales: ['en', 'de'],
        refs: ['main', 'v1'],
        generated: [
          { type: 'changelog', path: 'CHANGELOG.md', label: 'Releases' }
        ]
      }
    ],
    { defaultLocale: 'en' }
  );
  for (const source of sources)
    database.pages[source.collection] = [
      {
        path: `${source.prefix}/guide`,
        title: source.collection,
        rawbody: `Body ${source.collection}`
      }
    ];
  const text = await exportsText();
  expect(text.index).toContain('https://docs.example/de-DE/releases/guide.md');
  expect(text.index).not.toContain('https://docs.example/de-DE/v1/guide.md');
  expect(text.full).not.toContain(
    'Source: https://docs.example/de-DE/v1/guide'
  );
  expect(text.full).toContain(
    'Source: https://docs.example/de-DE/releases/guide'
  );
});

it.each([
  ['prefix_except_default', ['/guide', '/en-GB/guide']],
  ['prefix', ['/de-DE/guide', '/en-GB/guide']],
  ['prefix_and_default', ['/guide', '/de-DE/guide', '/en-GB/guide']],
  ['no_prefix', ['/guide']]
])(
  'respects %s with a non-English default locale',
  async (strategy, expected) => {
    i18n.defaultLocale = 'de-DE';
    i18nStrategy = strategy;
    sources = duxtManifest([{ path: 'docs', locales: ['de', 'en'] }], {
      defaultLocale: 'de'
    });
    database.pages.docs = [
      { path: '/guide', title: 'Deutsch', rawbody: 'Deutscher Text' }
    ];
    database.pages.docs_en = [
      { path: '/guide', title: 'English', rawbody: 'English body' }
    ];
    const text = await exportsText();
    const urls = [
      ...text.index.matchAll(/\]\(https:\/\/docs.example([^)]*)\)/g)
    ].map((match) => match[1]);
    expect(urls.sort()).toEqual(expected.map((path) => `${path}.md`).sort());
    const germanPath = strategy === 'prefix' ? '/de-DE/guide' : '/guide';
    expect(text.full).toContain(
      `Source: https://docs.example${germanPath}\n\nDeutscher Text`
    );
  }
);

it('keeps the unconfigured single-collection site working', async () => {
  sources = [];
  i18n.locales = [];
  database.pages.docs = [
    { path: '/guide', title: 'Guide', rawbody: 'Only body' }
  ];
  const text = await exportsText();
  expect(text.index.match(/https:\/\/docs.example/g)).toHaveLength(1);
  expect(text.full).toContain(
    'Source: https://docs.example/guide\n\nOnly body'
  );
});

it('uses the configured fallback before the original for an incomplete translation', async () => {
  sources = duxtManifest([{ path: 'docs', locales: ['en', 'de', 'fr'] }], {
    defaultLocale: 'en'
  });
  i18n.locales = ['en-GB', 'de-DE', 'zh-CN'];
  fallbackLocale = ['fr'];
  database.pages.docs = [
    { path: '/guide', title: 'Guide', rawbody: 'Original' }
  ];
  database.pages.docs_fr = [
    { path: '/guide', title: 'Guide français', rawbody: 'Texte français' }
  ];
  const text = await exportsText();
  expect(text.index).toContain(
    '[Guide français](https://docs.example/de-DE/guide.md)'
  );
  expect(text.full).toContain(
    'Source: https://docs.example/de-DE/guide\n\nTexte français'
  );
});

it.each([
  ['zh-TW', 'zh'],
  ['zh-TW', 'zh-CN'],
  ['zh-CN', 'zh-TW']
])(
  'exports nothing written in %2$s under %1$s but the original',
  async (reader, other) => {
    const publish = (locales: string[]) => {
      sources = duxtManifest([{ path: 'docs', locales }], {
        defaultLocale: locales[0]
      });
      database.pages = Object.fromEntries(
        sources.map(({ collection, locale }) => [
          collection,
          [{ path: '/guide', title: `In ${locale}`, rawbody: `Body ${locale}` }]
        ])
      );
    };
    const exported = async () => {
      const { index, full } = await exportsText();
      return {
        title: new RegExp(
          `\\[([^\\]]+)\\]\\(https://docs\\.example/${reader}/guide\\.md\\)`
        ).exec(index)?.[1],
        body: full
          .split(`Source: https://docs.example/${reader}/guide\n\n`)[1]
          ?.split('\n')[0]
      };
    };
    i18n.locales = ['en-GB', 'zh-CN', 'zh-TW'];

    publish(['en-GB', other]);
    for (const fallback of ['en-GB', other, [other, 'en-GB']]) {
      fallbackLocale = fallback;
      expect(await exported()).toEqual({
        title: 'In en-GB',
        body: 'Body en-GB'
      });
    }

    publish([other]);
    expect(await exported()).toEqual({
      title: `In ${other}`,
      body: `Body ${other}`
    });
  }
);

it('does not emit translations on a single-locale site', async () => {
  i18n.locales = ['en-GB'];
  database.pages.docs = [
    { path: '/guide', title: 'Guide', rawbody: 'Original' }
  ];
  database.pages.docs_de = [
    { path: '/only-german', title: 'Deutsch', rawbody: 'Unserved translation' }
  ];
  const text = await exportsText();
  expect(text.index.match(/https:\/\/docs.example/g)).toHaveLength(1);
  expect(text.full).not.toContain('Unserved translation');
});

// #198: one section per edition, in the order the site declares them, and the
// single "Pages" section on every site without editions.
it('groups llms.txt by edition', async () => {
  const { recordEditions } = await import('../build/sources/editions');
  sources = recordEditions(
    duxtManifest(
      [
        { path: 'php', slug: 'php' },
        { path: 'go', slug: 'go' }
      ],
      { defaultLocale: 'en' }
    ),
    ['php', 'go']
  );
  i18n.locales = ['en-GB'];
  const editions = {
    items: [
      { source: 'go', label: 'Go' },
      { source: 'php', label: { en: 'PHP' } }
    ]
  };
  vi.stubGlobal('useAppConfig', () => ({
    duxt: { title: 'Test docs', resolvedSources: sources, editions }
  }));
  const of = (prefix: string) =>
    sources.find((source) => source.prefix === prefix)!.collection;
  database.pages[of('/php')] = [
    { path: '/php/install', title: 'Install PHP', rawbody: 'PHP instructions' }
  ];
  database.pages[of('/go')] = [
    { path: '/go/install', title: 'Install Go', rawbody: 'Go instructions' }
  ];

  const index = await indexText();
  expect(index).not.toContain('## Pages');
  const go = index.indexOf('## Go');
  const php = index.indexOf('## PHP');
  expect(go).toBeGreaterThan(-1);
  expect(php).toBeGreaterThan(go);
  expect(index.slice(go, php)).toContain('/go/install.md');
  expect(index.slice(php)).toContain('/php/install.md');
});

describe('a site that serves both Chinese scripts', () => {
  beforeEach(() => {
    sources = duxtManifest([{ path: 'docs', locales: ['zh-CN', 'zh-TW'] }], {
      defaultLocale: 'zh-CN'
    });
    i18n = { locales: ['zh-CN', 'zh-TW'], defaultLocale: 'zh-CN' };
    fallbackLocale = 'en-GB';
  });

  it('hides a page whose translation opted out of search', async () => {
    database.pages.docs = [
      { path: '/private', title: 'Urtext', rawbody: 'Urtext body' }
    ];
    database.pages.docs_zh_TW = [
      { path: '/private', title: 'Reader', rawbody: 'Reader', search: false }
    ];
    const { index, full } = await exportsText();
    expect(index).toContain('https://docs.example/private.md');
    expect(index).not.toContain('/zh-TW/private');
    expect(full).toContain('Source: https://docs.example/private\n');
    expect(full).not.toContain('/zh-TW/private');
  });

  it('gives an original in the other script no more than a link', async () => {
    database.pages.docs = [
      {
        path: '/alone',
        title: 'Alone',
        description: 'Urtext description',
        rawbody: 'Urtext body'
      }
    ];
    const { index, full } = await exportsText();
    expect(index.split('\n')).toEqual(
      expect.arrayContaining([
        '- [Alone](https://docs.example/alone.md): Urtext description',
        '- [Alone](https://docs.example/zh-TW/alone.md)'
      ])
    );
    // This one hands over the page itself, as its address does.
    expect(full).toContain('Source: https://docs.example/zh-TW/alone\n');
  });
});
