import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const ref = <T>(value: T) => ({ value });
const computed = <T>(read: () => T) => ({
  get value() {
    return read();
  }
});
import { duxtManifest } from '../build/sections/sections-resolve';
import { useDuxtSearch } from '../app/composables/useDuxtSearch';

vi.mock('#build/duxt-section-targets.mjs', () => ({ default: {} }));

// The API reference's section types live in their package (#129); these
// suites exercise the core with stand-ins of the same shape.
vi.mock('../build/config/duxt-contributions', async (importOriginal) =>
  (await import('./fixtures/stand-in-sections')).withStandInSections(
    await importOriginal()
  )
);

const hit = (id: string, title = id) => ({
  id,
  title,
  titles: [],
  level: 1,
  content: title
});

let path = ref('/');
beforeEach(() => vi.stubGlobal('useLocalePath', () => (path: string) => path));
afterEach(() => {
  vi.unstubAllGlobals();
  path = ref('/');
});

it('lazily searches selected artefacts in both passes with page-level translation precedence', async () => {
  const manifest = duxtManifest([
    {
      path: 'docs',
      locales: ['en', 'de'],
      generated: [
        {
          type: 'openapi',
          path: 'api.yaml',
          label: 'API',
          versions: [{ version: 'v2' }, { version: 'v1' }]
        },
        { type: 'changelog', path: 'CHANGELOG.md', label: 'Releases' }
      ]
    }
  ]);
  const docs = manifest.find(
    (entry) => !entry.generated && entry.isDefault && entry.locale === 'en'
  )!;
  const translated = manifest.find(
    (entry) => !entry.generated && entry.isDefault && entry.locale === 'de'
  )!;
  const api = manifest.find(
    (entry) => entry.generated?.type === 'openapi' && entry.isDefault
  )!;
  const releases = manifest.find(
    (entry) => entry.generated?.type === 'changelog'
  )!;
  const current = ref(translated);
  const exact = vi.fn(async (collection: string, term: string) => {
    if (term === 'typo') return [];
    if (term === 'fallback' && collection === translated.collection) return [];
    if (collection === translated.collection)
      return [hit('/start#intro', 'Deutsch')];
    if (collection === docs.collection)
      return [
        hit('/start#intro', 'English'),
        hit('/start#english-only'),
        hit('/fallback#intro')
      ];
    return [
      hit(collection === api.collection ? '/api/unique' : '/releases/unique')
    ];
  });
  const fuzzy = vi.fn(async (collection: string) =>
    exact(collection, 'normal')
  );
  const initialize = vi.fn();
  const pages = vi.fn(async (collection: string) =>
    collection === translated.collection ? [{ path: '/start' }] : []
  );
  vi.stubGlobal('computed', computed);
  vi.stubGlobal('useDuxtConfig', () => ({ resolvedSources: manifest }));
  vi.stubGlobal('useDuxtPath', () => path);
  vi.stubGlobal('useDuxtCollection', () => ({ source: current }));
  vi.stubGlobal('useI18n', () => ({
    locale: ref('de'),
    fallbackLocale: ref('en')
  }));
  vi.stubGlobal('useSearchCollection', (collection: string) => ({
    status: ref('idle'),
    init: () => initialize(collection),
    search: async (term: string, options: { limit: number }) =>
      (await exact(collection, term)).slice(0, options.limit)
  }));
  vi.stubGlobal('useFuzzySearch', (collection: string) => ({
    search: () => fuzzy(collection)
  }));
  vi.stubGlobal('queryCollection', (collection: string) => ({
    select: () => ({ all: () => pages(collection) })
  }));
  const search = useDuxtSearch();
  expect(initialize).not.toHaveBeenCalled();
  expect(pages).not.toHaveBeenCalled();
  expect(fuzzy).not.toHaveBeenCalled();
  await search.init();
  expect(initialize.mock.calls.map(([name]) => name)).toEqual([
    translated.collection,
    docs.collection,
    api.collection,
    releases.collection
  ]);
  const results = await search.search('normal');
  expect(results.hits.map((entry) => entry.id)).toEqual([
    '/start#intro',
    '/fallback#intro',
    '/api/unique',
    '/releases/unique'
  ]);
  expect(results.hits[0]?.title).toBe('Deutsch');
  expect(fuzzy).not.toHaveBeenCalled();
  const approximate = await search.search('typo');
  expect(approximate.approximate).toBe(true);
  expect(approximate.hits).toEqual(results.hits);
  expect(fuzzy.mock.calls.map(([name]) => name)).toEqual([
    translated.collection,
    docs.collection,
    api.collection,
    releases.collection
  ]);
  const limited = await search.search('fallback', 1);
  expect(limited.hits[0]?.id).toBe('/fallback#intro');
  current.value = manifest.find(
    (entry) => entry.generated?.type === 'openapi' && !entry.isDefault
  )!;
  exact.mockClear();
  await search.search('normal');
  expect(exact.mock.calls[0]?.[0]).toBe(current.value.collection);
  expect(exact.mock.calls.map(([name]) => name)).toContain(
    translated.collection
  );
  expect(exact.mock.calls.map(([name]) => name)).not.toContain(api.collection);
});

it('labels hits with the source display name, its artefact and its version', async () => {
  const manifest = duxtManifest(
    [
      { path: 'docs', name: 'Handbook' },
      {
        path: 'www/demo/docs',
        slug: 'demo',
        name: { 'en-GB': 'Demo', de: 'Demonstration' },
        version: 'v3.x',
        generated: [
          { type: 'changelog', path: 'CHANGELOG.md', label: 'Releases' }
        ]
      }
    ],
    { showRepo: false, defaultRef: 'v3.x' }
  );
  const docs = manifest.find((entry) => entry.collection === 'docs')!;
  const found = vi.fn(async (collection: string) => [hit(`/${collection}#x`)]);

  vi.stubGlobal('computed', computed);
  vi.stubGlobal('useDuxtConfig', () => ({
    // Already resolved for the locale by `useDuxtConfig` in the real app.
    title: 'duxt',
    resolvedSources: manifest.map((entry) => ({
      ...entry,
      name: typeof entry.name === 'string' ? entry.name : entry.name?.['en-GB']
    }))
  }));
  vi.stubGlobal('useDuxtPath', () => path);
  vi.stubGlobal('useDuxtCollection', () => ({ source: ref(docs) }));
  vi.stubGlobal('useI18n', () => ({
    locale: ref('en-GB'),
    fallbackLocale: ref('en-GB')
  }));
  vi.stubGlobal('useSearchCollection', (collection: string) => ({
    status: ref('idle'),
    init: () => {},
    search: () => found(collection)
  }));
  vi.stubGlobal('useFuzzySearch', () => ({ search: async () => [] }));
  vi.stubGlobal('queryCollection', () => ({
    select: () => ({ all: async () => [] })
  }));

  const results = await useDuxtSearch().search('x');
  const sources = results.hits.map((entry) => entry.source);

  // The site's own documentation is NAMED, not labelled `/`.
  expect(sources[0]).toMatchObject({ name: 'Handbook' });
  expect(sources.some((entry) => entry?.name === '/')).toBe(false);
  // The demo carries its own name, and its changelog the artefact beside it.
  expect(sources.map((entry) => entry?.name)).toContain('Demo');
  expect(sources.map((entry) => entry?.artefact)).toContain('Releases');
});

it('looks a term up as written where the index cannot split words', async () => {
  const manifest = duxtManifest([{ path: 'docs' }]);
  vi.stubGlobal('useDuxtConfig', () => ({
    title: 'Handbook',
    resolvedSources: manifest
  }));
  vi.stubGlobal('ref', ref);
  vi.stubGlobal('computed', computed);
  vi.stubGlobal('useDuxtPath', () => path);
  vi.stubGlobal('useDuxtCollection', () => ({ source: ref(manifest[0]) }));
  vi.stubGlobal('useI18n', () => ({
    locale: ref('ja-JP'),
    fallbackLocale: ref('en-GB')
  }));
  const index = vi.fn(async () => [hit('/indexed')]);
  const literal = vi.fn(async (term: string) =>
    term === '図書館' ? [hit('/literal')] : []
  );
  vi.stubGlobal('useSearchCollection', () => ({
    status: ref('idle'),
    init: () => {},
    search: index
  }));
  vi.stubGlobal('useFuzzySearch', () => ({ search: async () => [], literal }));
  vi.stubGlobal('queryCollection', () => ({
    select: () => ({ all: async () => [] })
  }));
  const search = useDuxtSearch();
  const ids = async (term: string) => {
    const found = await search.search(term);
    expect(found.approximate).toBe(false);
    return found.hits.map((entry) => entry.id);
  };

  expect(await ids('図書館')).toEqual(['/literal']);
  expect(index).not.toHaveBeenCalled();
  // Nothing contains it: the index may still know better.
  expect(await ids('東京')).toEqual(['/indexed']);
  literal.mockClear();
  expect(await ids('library')).toEqual(['/indexed']);
  expect(literal).not.toHaveBeenCalled();
});

/**
 * `search: false` has to survive BOTH passes.
 *
 * The exact pass and the fuzzy fallback are two different indexes over the same
 * pages — Content's FTS table and a Fuse instance — and neither carries
 * frontmatter, so the opt-out can only be applied to the hits by path. Dropping
 * it from one pass and not the other is a page that stays hidden until the
 * reader mistypes, which is the worst possible spelling of the bug.
 */
it('drops a page that opted out of search from both the exact and fuzzy passes', async () => {
  const manifest = duxtManifest([{ path: 'docs' }]);
  const docs = manifest.find((entry) => entry.collection === 'docs')!;

  const found = vi.fn(async () => [hit('/legal#terms'), hit('/guide#intro')]);
  const fuzzy = vi.fn(async () => [hit('/legal#terms'), hit('/guide#intro')]);

  vi.stubGlobal('computed', computed);
  vi.stubGlobal('useDuxtConfig', () => ({ resolvedSources: manifest }));
  vi.stubGlobal('useDuxtPath', () => path);
  vi.stubGlobal('useDuxtCollection', () => ({ source: ref(docs) }));
  vi.stubGlobal('useI18n', () => ({
    locale: ref('en'),
    fallbackLocale: ref('en')
  }));
  vi.stubGlobal('useSearchCollection', () => ({
    status: ref('idle'),
    init: () => {},
    search: () => found()
  }));
  vi.stubGlobal('useFuzzySearch', () => ({ search: () => fuzzy() }));

  const selected: string[][] = [];
  vi.stubGlobal('queryCollection', () => ({
    select: (...fields: string[]) => {
      selected.push(fields);
      return {
        all: async () => [{ path: '/guide' }, { path: '/legal', search: false }]
      };
    }
  }));

  const search = useDuxtSearch();

  // The opt-out is only readable if the field was asked for — Content returns
  // exactly the columns named, so a missed `select` is a silently ignored flag.
  const exact = await search.search('terms');
  expect(selected.every((fields) => fields.includes('search'))).toBe(true);
  expect(exact.hits.map((entry) => entry.id)).toEqual(['/guide#intro']);

  // Nothing matched exactly, so the fuzzy pass runs — and hides the same page.
  found.mockResolvedValueOnce([]);
  const approximate = await search.search('trms');
  expect(approximate.approximate).toBe(true);
  expect(approximate.hits.map((entry) => entry.id)).toEqual(['/guide#intro']);
});

it.each([
  ['zh-CN', 'zh-TW'],
  ['zh-TW', 'zh-CN']
])(
  'gives a page only %s has as one link to a %s reader',
  async (original, reader) => {
    const manifest = duxtManifest(
      [{ path: 'docs', locales: [original, 'en-GB'] }],
      { defaultLocale: original }
    );
    const sections = [
      { ...hit('/alone', 'Alone'), content: 'Urtext body' },
      ...Array.from({ length: 30 }, (_, index) => ({
        ...hit(`/alone#urtext-${index}`, 'Urtext heading'),
        titles: ['Urtext parent'],
        level: 2
      })),
      hit('/second#urtext', 'Urtext heading')
    ];
    let matches = true;
    const answer = (collection: string, limit: number) =>
      collection === 'docs' ? sections.slice(0, limit) : [];
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('useDuxtConfig', () => ({ resolvedSources: manifest }));
    vi.stubGlobal('useDuxtPath', () => path);
    vi.stubGlobal('useDuxtCollection', () => ({ source: ref(manifest[0]) }));
    const locale = ref(reader);
    vi.stubGlobal('useI18n', () => ({
      locale,
      fallbackLocale: ref('en-GB')
    }));
    vi.stubGlobal('useSearchCollection', (collection: string) => ({
      init: () => {},
      search: async (_: string, { limit }: { limit: number }) =>
        matches ? answer(collection, limit) : []
    }));
    vi.stubGlobal('useFuzzySearch', (collection: string) => ({
      search: async (_: string, limit: number) => answer(collection, limit)
    }));
    vi.stubGlobal('queryCollection', (collection: string) => ({
      select: () => ({
        all: async () =>
          collection === 'docs'
            ? [
                { path: '/alone', title: 'Alone' },
                { path: '/second', title: 'Second' }
              ]
            : []
      })
    }));
    const search = useDuxtSearch();
    const link = (id: string, title: string) => ({
      id,
      title,
      titles: [],
      level: 1,
      content: '',
      source: undefined
    });
    const links = [link('/alone', 'Alone'), link('/second', 'Second')];

    expect((await search.search('Urtext', 5)).hits).toEqual(links);
    matches = false;
    expect(await search.search('Urtxet', 5)).toEqual({
      hits: links,
      approximate: true
    });

    // Who reads the original's script gets what was found.
    matches = true;
    locale.value = original;
    expect((await search.search('Urtext', 5)).hits[1]).toMatchObject({
      id: '/alone#urtext-0',
      title: 'Urtext heading'
    });
  }
);

// #198: on an edition page search keeps to that edition and counts the other
// editions' hits as one line; widening the scope searches all of them.
it('keeps to the current edition and counts the others', async () => {
  path = ref('/php/install');
  const { recordEditions } = await import('../build/sources/editions');
  const manifest = recordEditions(
    duxtManifest([
      { path: 'php', slug: 'php' },
      { path: 'go', slug: 'go' },
      { path: 'shared', slug: 'shared' }
    ]),
    ['php', 'go']
  );
  const of = (prefix: string) =>
    manifest.find((entry) => entry.prefix === prefix)!;
  const searched = vi.fn();
  vi.stubGlobal('computed', computed);
  vi.stubGlobal('useDuxtConfig', () => ({
    resolvedSources: manifest,
    editions: {
      items: [
        { source: 'php', label: 'PHP' },
        { source: 'go', label: 'Go' }
      ]
    }
  }));
  vi.stubGlobal('useDuxtPath', () => path);
  vi.stubGlobal('useDuxtCollection', () => ({ source: ref(of('/php')) }));
  vi.stubGlobal('useI18n', () => ({
    locale: ref('en'),
    fallbackLocale: ref('en')
  }));
  vi.stubGlobal('useSearchCollection', (collection: string) => ({
    status: ref('idle'),
    init: async () => {},
    search: async () => {
      searched(collection);
      const prefix = manifest.find((e) => e.collection === collection)!.prefix;
      return [hit(`${prefix}/install`), hit(`${prefix}/models`)];
    }
  }));
  vi.stubGlobal('useFuzzySearch', () => ({ search: async () => [] }));
  vi.stubGlobal('queryCollection', () => ({
    select: () => ({ all: async () => [] })
  }));

  const search = useDuxtSearch();
  expect(search.scopable.value).toBe(true);

  const scoped = await search.search('install');
  const ids = scoped.hits.map((entry) => entry.id);
  expect(ids).toContain('/php/install');
  // A source of no edition stays in reach.
  expect(ids).toContain('/shared/install');
  expect(ids.some((id) => id.startsWith('/go/'))).toBe(false);
  expect(await search.countElsewhere('install')).toEqual([
    { edition: 'go', label: 'Go', count: 2, capped: false }
  ]);
  // The limit caps each collection's list: a full one is a lower bound.
  expect(await search.countElsewhere('install', 2)).toEqual([
    { edition: 'go', label: 'Go', count: 2, capped: true }
  ]);

  search.scope.value = 'all';
  const all = await search.search('install');
  expect(all.hits.map((entry) => entry.id)).toContain('/go/install');
  expect(await search.countElsewhere('install')).toEqual([]);
});

// #198 review: the landing page of a site whose every source is prefixed is
// served the first source as a fallback; that is not an edition to keep to.
it('leaves the landing page unscoped', async () => {
  const { recordEditions } = await import('../build/sources/editions');
  const manifest = recordEditions(
    duxtManifest([
      { path: 'php', slug: 'php' },
      { path: 'go', slug: 'go' }
    ]),
    ['php', 'go']
  );
  path = ref('/');
  vi.stubGlobal('computed', computed);
  vi.stubGlobal('useDuxtConfig', () => ({
    resolvedSources: manifest,
    editions: {
      items: [
        { source: 'php', label: 'PHP' },
        { source: 'go', label: 'Go' }
      ]
    }
  }));
  vi.stubGlobal('useDuxtPath', () => path);
  vi.stubGlobal('useDuxtCollection', () => ({ source: ref(manifest[0]) }));
  vi.stubGlobal('useI18n', () => ({
    locale: ref('en'),
    fallbackLocale: ref('en')
  }));
  vi.stubGlobal('useSearchCollection', (collection: string) => ({
    status: ref('idle'),
    init: async () => {},
    search: async () => {
      const prefix = manifest.find((e) => e.collection === collection)!.prefix;
      return [hit(`${prefix}/install`)];
    }
  }));
  vi.stubGlobal('useFuzzySearch', () => ({ search: async () => [] }));
  vi.stubGlobal('queryCollection', () => ({
    select: () => ({ all: async () => [] })
  }));

  const search = useDuxtSearch();
  expect(search.scopable.value).toBe(false);
  expect(search.edition.value).toBeUndefined();
  const found = await search.search('install');
  expect(found.hits.map((entry) => entry.id).sort()).toEqual([
    '/go/install',
    '/php/install'
  ]);
  expect(await search.countElsewhere('install')).toEqual([]);
});

// #198 review rounds 3 and 4: another edition failing or stalling leaves the
// results of the edition being read intact and on time; only the summary
// line is lost or late.
it.each(['rejected', 'pending'] as const)(
  'keeps the scoped results when another edition is %s',
  async (mode) => {
    const unavailable = () =>
      mode === 'rejected'
        ? Promise.reject(new Error('unavailable'))
        : new Promise<never>(() => {});
    const { recordEditions } = await import('../build/sources/editions');
    const manifest = recordEditions(
      duxtManifest([
        { path: 'php', slug: 'php' },
        { path: 'go', slug: 'go' }
      ]),
      ['php', 'go']
    );
    const go = manifest.find((entry) => entry.prefix === '/go')!;
    path = ref('/php/install');
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('useDuxtConfig', () => ({
      resolvedSources: manifest,
      editions: {
        items: [
          { source: 'php', label: 'PHP' },
          { source: 'go', label: 'Go' }
        ]
      }
    }));
    vi.stubGlobal('useDuxtPath', () => path);
    vi.stubGlobal('useDuxtCollection', () => ({ source: ref(manifest[0]) }));
    vi.stubGlobal('useI18n', () => ({
      locale: ref('en'),
      fallbackLocale: ref('en')
    }));
    vi.stubGlobal('useSearchCollection', (collection: string) => ({
      status: ref('idle'),
      init: async () => {},
      search: async () => {
        if (collection === go.collection) return unavailable();
        return [hit('/php/install')];
      }
    }));
    vi.stubGlobal('useFuzzySearch', () => ({ search: async () => [] }));
    vi.stubGlobal('queryCollection', (collection: string) => ({
      select: () => ({
        all: async () => {
          if (collection === go.collection) return unavailable();
          return [];
        }
      })
    }));

    const late = Symbol('late');
    const inTime = <T>(promise: Promise<T>) =>
      Promise.race([
        promise,
        new Promise<typeof late>((done) => setTimeout(() => done(late), 200))
      ]);
    const search = useDuxtSearch();
    const found = await inTime(search.search('install'));
    expect(found).not.toBe(late);
    expect(
      (found as Awaited<ReturnType<typeof search.search>>).hits.map(
        (entry) => entry.id
      )
    ).toEqual(['/php/install']);
    // The summary never rejects: empty when the edition failed, still out
    // when it stalls — and the results above did not wait for it.
    expect(await inTime(search.countElsewhere('install'))).toEqual(
      mode === 'rejected' ? [] : late
    );
  }
);

// #198 review round 5: widening while the background summary is still
// building another edition's index joins that load instead of skipping it.
it('widens into an edition the summary is still indexing', async () => {
  const { recordEditions } = await import('../build/sources/editions');
  const manifest = recordEditions(
    duxtManifest([
      { path: 'php', slug: 'php' },
      { path: 'go', slug: 'go' }
    ]),
    ['php', 'go']
  );
  const go = manifest.find((entry) => entry.prefix === '/go')!;
  let release!: () => void;
  const indexing = new Promise<void>((done) => (release = done));
  const ready = new Set<string>();
  const loads = vi.fn();
  path = ref('/php/install');
  vi.stubGlobal('computed', computed);
  vi.stubGlobal('useDuxtConfig', () => ({
    resolvedSources: manifest,
    editions: {
      items: [
        { source: 'php', label: 'PHP' },
        { source: 'go', label: 'Go' }
      ]
    }
  }));
  vi.stubGlobal('useDuxtPath', () => path);
  vi.stubGlobal('useDuxtCollection', () => ({ source: ref(manifest[0]) }));
  vi.stubGlobal('useI18n', () => ({
    locale: ref('en'),
    fallbackLocale: ref('en')
  }));
  vi.stubGlobal('useSearchCollection', (collection: string) => {
    const status = ref('idle');
    return {
      status,
      init: async () => {
        loads(collection);
        status.value = 'loading';
        if (collection === go.collection) await indexing;
        status.value = 'ready';
        ready.add(collection);
      },
      // An index not built yet answers nothing, as Content's does.
      search: async () => {
        if (!ready.has(collection)) return [];
        const prefix = manifest.find(
          (e) => e.collection === collection
        )!.prefix;
        return [hit(`${prefix}/install`)];
      }
    };
  });
  vi.stubGlobal('useFuzzySearch', () => ({ search: async () => [] }));
  vi.stubGlobal('queryCollection', () => ({
    select: () => ({ all: async () => [] })
  }));

  const search = useDuxtSearch();
  await search.search('install');
  // The summary starts indexing Go in the background, and stalls there.
  const summary = search.countElsewhere('install');
  await new Promise((done) => setTimeout(done, 0));
  search.scope.value = 'all';
  const widened = search.search('install');
  // Time enough for a search that skipped Go to finish without it.
  await new Promise((done) => setTimeout(done, 50));
  release();
  const ids = (await widened).hits.map((entry) => entry.id);
  expect(ids).toContain('/go/install');
  expect(ids).toContain('/php/install');
  // Go was indexed once, by whichever caller came first.
  expect(
    loads.mock.calls.filter(([name]) => name === go.collection)
  ).toHaveLength(1);
  await summary;
});
