import { describe, expect, it } from 'vitest';
import {
  counterpartEntry,
  counterpartTarget,
  type EditionPage,
  editionCounterparts,
  type EditionCounterparts,
  type CounterpartSource
} from '../build/sources/edition-counterparts';
import {
  sourcesForRoute,
  type DuxtResolvedSource
} from '../build/sources/sources-resolve';

/** Every option a page offers a reader whose chain is `chain`. */
function resolved(
  entry: EditionPage | undefined,
  chain: { locale?: string }[] = [{}]
) {
  if (!entry) return undefined;
  return Object.fromEntries(
    Object.keys(entry.targets).map((edition) => [
      edition,
      counterpartTarget(entry, edition, () => chain)
    ])
  );
}

// PHP unversioned (the main edition), Go on `v2`/`v1`, Rust on `1.x`/`0.x`:
// three editions on different version axes (#194).
const sources: CounterpartSource[] = [
  { collection: 'php', prefix: '/php', edition: 'php', isDefault: true },
  {
    collection: 'php_api',
    prefix: '/php/api',
    edition: 'php',
    isDefault: true,
    generated: { slug: 'api' }
  },
  {
    collection: 'go_v2',
    prefix: '/go',
    edition: 'go',
    version: 'v2',
    isDefault: true
  },
  {
    collection: 'go_v1',
    prefix: '/go/v1',
    edition: 'go',
    version: 'v1',
    isDefault: false
  },
  {
    collection: 'rust_1',
    prefix: '/rust',
    edition: 'rust',
    version: '1.x',
    isDefault: true
  },
  {
    collection: 'rust_0',
    prefix: '/rust/0.x',
    edition: 'rust',
    version: '0.x',
    isDefault: false
  },
  { collection: 'other', prefix: '/other', isDefault: true }
];

const page = (
  collection: string,
  path: string,
  content: Record<string, unknown> = {}
) => ({
  collection,
  path,
  file: `${path}.md`,
  content: { title: path, ...content }
});

const pages = [
  page('php', '/php'),
  page('php', '/php/install'),
  page('php', '/php/guide'),
  page('php', '/php/guide/models', { editions: { go: 'orm/models' } }),
  page('php', '/php/only-php'),
  page('php_api', '/php/api/users'),
  page('go_v2', '/go'),
  page('go_v2', '/go/install'),
  page('go_v2', '/go/orm/models'),
  page('go_v1', '/go/v1'),
  page('go_v1', '/go/v1/install'),
  page('go_v1', '/go/v1/guide/models'),
  page('rust_1', '/rust'),
  page('rust_1', '/rust/install'),
  page('rust_1', '/rust/guide'),
  page('rust_0', '/rust/0.x'),
  page('other', '/other/install')
];

const editions = ['php', 'go', 'rust'];

describe('editionCounterparts', () => {
  const table = editionCounterparts(pages, sources, editions);

  it('takes the same path where the other edition has it', () => {
    expect(resolved(table['/php/install']!['']!)).toEqual({
      go: { to: '/go/install', exact: true },
      rust: { to: '/rust/install', exact: true }
    });
  });

  it('takes a declared counterpart first, one way only', () => {
    expect(resolved(table['/php/guide/models']!['']!)!.go).toEqual({
      to: '/go/orm/models',
      exact: true
    });
    // Go's page declares nothing, so PHP has no page at `orm/models`.
    expect(resolved(table['/go/orm/models']!['']!)!.php).toEqual({
      to: '/php',
      exact: false
    });
  });

  it('falls back to the nearest parent, then the start page', () => {
    expect(resolved(table['/php/guide/models']!['']!)!.rust).toEqual({
      to: '/rust/guide',
      exact: false
    });
    expect(resolved(table['/php/only-php']!['']!)).toEqual({
      go: { to: '/go', exact: false },
      rust: { to: '/rust', exact: false }
    });
  });

  it("always targets the other edition's default version", () => {
    // From Go's old `v1`, by its path inside the edition: `guide/models`.
    expect(resolved(table['/go/v1/guide/models']!['']!)).toEqual({
      php: { to: '/php/guide/models', exact: true },
      rust: { to: '/rust/guide', exact: false }
    });
    expect(resolved(table['/rust/0.x']!['']!)!.go).toEqual({
      to: '/go',
      exact: true
    });
  });

  // Go has no `api` section: the landing, never a docs page (verdict).
  it("sends a generated section's page to a landing where the target has no section", () => {
    expect(resolved(table['/php/api/users']!['']!)!.go).toEqual({
      to: '/go',
      exact: false
    });
  });

  it('records the edition and title, and skips pages of no edition', () => {
    expect(table['/php/install']!['']).toMatchObject({
      edition: 'php',
      title: '/php/install'
    });
    expect(table['/other/install']).toBeUndefined();
  });

  it('lands on a configured fallback before the start page', () => {
    expect(
      resolved(
        editionCounterparts(pages, sources, editions, { go: 'install' })[
          '/php/only-php'
        ]!['']
      )!.go
    ).toEqual({ to: '/go/install', exact: false });
  });

  it('fails on a declared counterpart that is no page', () => {
    expect(() =>
      editionCounterparts(
        [...pages, page('php', '/php/renamed', { editions: { go: 'gone' } })],
        sources,
        editions
      )
    ).toThrow(/editions\.go: "gone".*no page at \/go\/gone/);
  });

  it('fails on a counterpart for no edition, or for its own', () => {
    expect(() =>
      editionCounterparts(
        [page('php', '/php/x', { editions: { java: 'x' } })],
        sources,
        editions
      )
    ).toThrow(/"java" is no edition/);
    expect(() =>
      editionCounterparts(
        [page('php', '/php/x', { editions: { php: 'x' } })],
        sources,
        editions
      )
    ).toThrow(/its own edition/);
  });

  it('fails on a fallback that is no page', () => {
    expect(() =>
      editionCounterparts(pages, sources, editions, { go: 'missing' })
    ).toThrow(/fallback.*\/go\/missing/);
  });

  // Content gives translations the same path; each keeps its own
  // counterpart (review of #213).
  it('keeps a counterpart per locale', () => {
    const localised: CounterpartSource[] = [
      {
        collection: 'php_en',
        prefix: '/php',
        edition: 'php',
        isDefault: true,
        locale: 'en',
        isDefaultLocale: true
      },
      {
        collection: 'php_fr',
        prefix: '/php',
        edition: 'php',
        isDefault: true,
        locale: 'fr'
      },
      {
        collection: 'go_en',
        prefix: '/go',
        edition: 'go',
        isDefault: true,
        locale: 'en',
        isDefaultLocale: true
      },
      {
        collection: 'go_fr',
        prefix: '/go',
        edition: 'go',
        isDefault: true,
        locale: 'fr'
      }
    ];
    const rows = [
      page('php_en', '/php/models', {
        title: 'Models',
        editions: { go: 'models' }
      }),
      page('php_fr', '/php/models', {
        title: 'Modèles',
        editions: { go: 'orm/models' }
      }),
      page('go_en', '/go/models'),
      page('go_fr', '/go/orm/models')
    ];
    const en = [{ locale: 'en' }];
    const fr = [{ locale: 'fr' }, { locale: 'en' }];
    for (const order of [rows, [...rows].reverse()]) {
      const table = editionCounterparts(order, localised, ['php', 'go']);
      expect(table['/php/models']!.en!.title).toBe('Models');
      expect(resolved(table['/php/models']!.en, en)).toEqual({
        go: { to: '/go/models', exact: true }
      });
      expect(table['/php/models']!.fr!.title).toBe('Modèles');
      expect(resolved(table['/php/models']!.fr, fr)).toEqual({
        go: { to: '/go/orm/models', exact: true }
      });
    }
  });

  // An edition with content and no index has no start page: the fallback is
  // a page that exists, never a 404 (review of #213).
  it('falls back to a page that exists where the edition has no index', () => {
    const table = editionCounterparts(
      [
        page('php', '/php/only-php'),
        page('go_v2', '/go/install'),
        page('go_v2', '/go/a/b')
      ],
      sources,
      ['php', 'go']
    );
    expect(resolved(table['/php/only-php']!['']!)!.go).toEqual({
      to: '/go/install',
      exact: false
    });
  });

  it('offers no target in an edition with no page at all', () => {
    const table = editionCounterparts([page('php', '/php/x')], sources, [
      'php',
      'go'
    ]);
    expect(resolved(table['/php/x']!['']!)).toEqual({});
  });

  // The locale order of the page being read: a French reader with German
  // before English sees the German page, so its counterpart (review of #213).
  it("answers in the served page's locale order", () => {
    const table: EditionCounterparts = {
      '/php/models': {
        en: {
          edition: 'php',
          targets: { go: { '': { to: '/go/models', exact: true, rank: 1 } } }
        },
        de: {
          edition: 'php',
          targets: {
            go: { '': { to: '/go/orm/models', exact: true, rank: 1 } }
          }
        }
      }
    };
    const chain = [{ locale: 'fr' }, { locale: 'de' }, { locale: 'en' }];
    expect(
      resolved(counterpartEntry(table, '/php/models', chain))!.go?.to
    ).toBe('/go/orm/models');
    expect(
      resolved(counterpartEntry(table, '/php/models', [{ locale: 'en' }]))!.go
        ?.to
    ).toBe('/go/models');
    expect(counterpartEntry(table, '/php/models', [{ locale: 'fr' }])).toBe(
      undefined
    );
  });

  // Found once per tree: thousands of unmatched pages stay linear.
  it('falls back across large trees without an index in linear time', () => {
    const rows = [];
    for (let i = 0; i < 2000; i++) {
      rows.push(page('php', `/php/p${i}/x`), page('go_v2', `/go/g${i}/y`));
    }
    const started = performance.now();
    const table = editionCounterparts(rows, sources, ['php', 'go']);
    expect(performance.now() - started).toBeLessThan(2000);
    expect(resolved(table['/php/p7/x']!['']!)!.go).toEqual({
      to: '/go/g0/y',
      exact: false
    });
  });

  // A partially translated destination: the renderer serves the original
  // where French has no page, so the original's page is the counterpart
  // (review of #213).
  describe('a partially translated target edition', () => {
    const localised: CounterpartSource[] = [
      {
        collection: 'php_en',
        prefix: '/php',
        edition: 'php',
        isDefault: true,
        locale: 'en',
        isDefaultLocale: true
      },
      {
        collection: 'php_fr',
        prefix: '/php',
        edition: 'php',
        isDefault: true,
        locale: 'fr'
      },
      {
        collection: 'go_en',
        prefix: '/go',
        edition: 'go',
        isDefault: true,
        locale: 'en',
        isDefaultLocale: true
      },
      {
        collection: 'go_fr',
        prefix: '/go',
        edition: 'go',
        isDefault: true,
        locale: 'fr'
      }
    ];
    const fr = [{ locale: 'fr' }, { locale: 'en' }];

    it('finds the counterpart in an empty translation', () => {
      const table = editionCounterparts(
        [page('php_fr', '/php/models'), page('go_en', '/go/models')],
        localised,
        ['php', 'go']
      );
      expect(resolved(table['/php/models']!.fr, fr)).toEqual({
        go: { to: '/go/models', exact: true }
      });
    });

    it('prefers an exact original over a translated parent', () => {
      const table = editionCounterparts(
        [
          page('php_fr', '/php/guide/models'),
          page('go_fr', '/go/guide'),
          page('go_fr', '/go/other'),
          page('go_en', '/go/guide/models')
        ],
        localised,
        ['php', 'go']
      );
      expect(resolved(table['/php/guide/models']!.fr, fr)).toEqual({
        go: { to: '/go/guide/models', exact: true }
      });
      // Without the original in the chain, the translated parent answers.
      expect(
        resolved(table['/php/guide/models']!.fr, [{ locale: 'fr' }])
      ).toEqual({ go: { to: '/go/guide', exact: false } });
    });

    it('accepts a declared counterpart only the original has', () => {
      const table = editionCounterparts(
        [
          page('php_fr', '/php/models', { editions: { go: 'orm/models' } }),
          page('go_fr', '/go/models'),
          page('go_en', '/go/orm/models')
        ],
        localised,
        ['php', 'go']
      );
      expect(resolved(table['/php/models']!.fr, fr)).toEqual({
        go: { to: '/go/orm/models', exact: true }
      });
    });
  });

  // A destination with docs in French and English and a generated section in
  // English only: each candidate is judged by the chain at ITS path, so the
  // declared French page is not lost to an English one (review of #213).
  it('judges each candidate by the locale chain at its own path', () => {
    const mixed: CounterpartSource[] = [
      {
        collection: 'php_en',
        prefix: '/php',
        edition: 'php',
        isDefault: true,
        locale: 'en',
        isDefaultLocale: true
      },
      {
        collection: 'php_fr',
        prefix: '/php',
        edition: 'php',
        isDefault: true,
        locale: 'fr'
      },
      {
        collection: 'go_en',
        prefix: '/go',
        edition: 'go',
        isDefault: true,
        locale: 'en',
        isDefaultLocale: true
      },
      {
        collection: 'go_fr',
        prefix: '/go',
        edition: 'go',
        isDefault: true,
        locale: 'fr'
      },
      {
        collection: 'goapi_en',
        prefix: '/go/api',
        edition: 'go',
        isDefault: true,
        locale: 'en',
        isDefaultLocale: true,
        generated: { slug: 'api' }
      }
    ];
    const table = editionCounterparts(
      [
        page('php_fr', '/php/api/models', { editions: { go: 'guide/models' } }),
        page('go_fr', '/go/guide/models'),
        page('go_en', '/go'),
        page('goapi_en', '/go/api/models')
      ],
      mixed,
      ['php', 'go']
    );
    const chainFor = (path: string) =>
      sourcesForRoute(path, 'fr', mixed as unknown as DuxtResolvedSource[]);
    expect(
      counterpartTarget(table['/php/api/models']!.fr!, 'go', chainFor)
    ).toEqual({ to: '/go/guide/models', exact: true });
    // One chain for every candidate — the first one's — loses it.
    const first = chainFor('/go/api/models');
    expect(
      counterpartTarget(table['/php/api/models']!.fr!, 'go', () => first)
    ).toEqual({ to: '/go', exact: false });
  });

  // Two version axes, the secondary default omitted: no silent skip, and so
  // no unchecked `editions: { go: 'typo' }` (review of #213).
  it('fails for an edition with versions but no default', () => {
    const undecided = sources.map((source) =>
      source.edition === 'go' ? { ...source, isDefault: false } : source
    );
    const rows = [
      page('php', '/php/models', { editions: { go: 'typo' } }),
      page('go_v2', '/go/v2/models')
    ];
    expect(() => editionCounterparts(rows, undecided, editions)).toThrow(
      /the go edition has no default version among v2, v1.*`default: true`/
    );
  });

  // Unversioned docs beside a generated section versioned on its own: the
  // section's prefix is not the edition root, so `/api` survives the switch
  // (review of #213).
  it('maps a generated section to the same section, never to docs', () => {
    const sectioned: CounterpartSource[] = [
      { collection: 'php', prefix: '/php', edition: 'php', isDefault: true },
      {
        collection: 'php_api_v2',
        prefix: '/php/api',
        edition: 'php',
        version: 'v2',
        isDefault: true,
        generated: { slug: 'api' }
      },
      {
        collection: 'php_api_v1',
        prefix: '/php/v1/api',
        edition: 'php',
        version: 'v1',
        isDefault: false,
        generated: { slug: 'api' }
      },
      { collection: 'go', prefix: '/go', edition: 'go', isDefault: true },
      {
        collection: 'go_api_v3',
        prefix: '/go/api',
        edition: 'go',
        version: 'v3',
        isDefault: true,
        generated: { slug: 'api' }
      }
    ];
    const table = editionCounterparts(
      [
        page('php', '/php/models'),
        page('php_api_v2', '/php/api/models'),
        page('php_api_v1', '/php/v1/api/models'),
        page('go', '/go/models'),
        page('go_api_v3', '/go/api/models'),
        page('php_api_v2', '/php/api/only'),
        page('go', '/go'),
        page('go', '/go/only')
      ],
      sectioned,
      ['php', 'go']
    );
    expect(resolved(table['/php/api/models']![''])).toEqual({
      go: { to: '/go/api/models', exact: true }
    });
    expect(resolved(table['/php/v1/api/models']![''])).toEqual({
      go: { to: '/go/api/models', exact: true }
    });
    expect(resolved(table['/go/api/models']![''])).toEqual({
      php: { to: '/php/api/models', exact: true }
    });
    expect(resolved(table['/php/models']![''])).toEqual({
      go: { to: '/go/models', exact: true }
    });
    // `/go/only` is a docs page: not the counterpart of a section page.
    expect(resolved(table['/php/api/only']![''])).toEqual({
      go: { to: '/go', exact: false }
    });
  });

  // A docs page under a generated section's prefix is served by the
  // section's collection, which lacks it: never a candidate (review of #213).
  describe('a docs page shadowed by a generated section', () => {
    const shadowing: CounterpartSource[] = [
      { collection: 'php', prefix: '/php', edition: 'php', isDefault: true },
      { collection: 'go', prefix: '/go', edition: 'go', isDefault: true },
      {
        collection: 'go_api',
        prefix: '/go/api',
        edition: 'go',
        isDefault: true,
        generated: { slug: 'api' }
      }
    ];
    const rows = [
      page('php', '/php/api/models'),
      page('go', '/go'),
      page('go', '/go/api/models'),
      page('go_api', '/go/api/reference')
    ];

    it('goes on through the fallback order', () => {
      const table = editionCounterparts(rows, shadowing, ['php', 'go']);
      expect(resolved(table['/php/api/models']![''])).toEqual({
        go: { to: '/go', exact: false }
      });
    });

    it('fails the build for a declared counterpart it shadows', () => {
      expect(() =>
        editionCounterparts(
          [
            page('php', '/php/models', { editions: { go: 'api/models' } }),
            ...rows.slice(1)
          ],
          shadowing,
          ['php', 'go']
        )
      ).toThrow(/the go edition has no page at \/go\/api\/models/);
    });
  });

  // #215: ownership is the renderer's rule. A prefix only a translation has —
  // an older Go `v1` in French alone — claims nothing, so the English
  // `/go/v1/models` that `/go` serves is a counterpart, and an exact one.
  describe('an older version only a translation has', () => {
    const withV1 = (locales: ('en' | 'fr')[]): CounterpartSource[] => [
      ...(['en', 'fr'] as const).flatMap((locale) => [
        {
          collection: `php_${locale}`,
          prefix: '/php',
          edition: 'php',
          isDefault: true,
          locale,
          isDefaultLocale: locale === 'en'
        },
        {
          collection: `go_${locale}`,
          prefix: '/go',
          edition: 'go',
          version: 'v2',
          isDefault: true,
          locale,
          isDefaultLocale: locale === 'en'
        }
      ]),
      ...locales.map((locale) => ({
        collection: `go_v1_${locale}`,
        prefix: '/go/v1',
        edition: 'go',
        version: 'v1',
        isDefault: false,
        locale,
        isDefaultLocale: locale === 'en'
      }))
    ];
    const rows = [
      page('php_en', '/php/v1/models'),
      page('go_en', '/go'),
      page('go_en', '/go/v1/models'),
      page('go_v1_fr', '/go/v1/install')
    ];

    it('offers the page the site serves there as exact', () => {
      const frenchOnly = withV1(['fr']);
      const table = editionCounterparts(rows, frenchOnly, ['php', 'go']);
      expect(resolved(table['/php/v1/models']!.en, [{ locale: 'en' }])).toEqual(
        {
          go: { to: '/go/v1/models', exact: true }
        }
      );
      // The renderer agrees about who serves it.
      expect(
        sourcesForRoute(
          '/go/v1/models',
          'en',
          frenchOnly as unknown as DuxtResolvedSource[]
        )[0]?.collection
      ).toBe('go_en');
    });

    it('still treats it as shadowed where the version has the original', () => {
      const both = withV1(['en', 'fr']);
      const table = editionCounterparts(rows, both, ['php', 'go']);
      expect(resolved(table['/php/v1/models']!.en, [{ locale: 'en' }])).toEqual(
        {
          go: { to: '/go', exact: false }
        }
      );
      expect(
        sourcesForRoute(
          '/go/v1/models',
          'en',
          both as unknown as DuxtResolvedSource[]
        )[0]?.collection
      ).toBe('go_v1_en');
    });

    // Review of #238: the way back. A French reader on `/go/v1/models` is
    // served the ENGLISH default-version page (the default version has no
    // French translation of it, and the French-only v1 claims no path). The
    // entry the switcher reads must be that page's, not the unreachable
    // French v1 row whose version-relative path `models` points at
    // `/php/models`.
    it('offers the served page’s counterpart on the way back', () => {
      const frenchOnly = withV1(['fr']);
      const table = editionCounterparts(
        [
          page('php_en', '/php/models'),
          page('php_en', '/php/v1/models'),
          page('go_en', '/go'),
          page('go_en', '/go/v1/models'),
          page('go_v1_fr', '/go/v1/models')
        ],
        frenchOnly,
        ['php', 'go']
      );
      const chainFor = (path: string) =>
        sourcesForRoute(
          path,
          'fr',
          frenchOnly as unknown as DuxtResolvedSource[]
        );

      const entry = counterpartEntry(
        table,
        '/go/v1/models',
        chainFor('/go/v1/models')
      );
      expect(entry?.edition).toBe('go');
      expect(counterpartTarget(entry!, 'php', chainFor)).toEqual({
        to: '/php/v1/models',
        exact: true
      });
      // The unreachable French v1 row writes no entry at all.
      expect(table['/go/v1/models']?.fr).toBeUndefined();
    });
  });

  it('is empty without a second edition', () => {
    expect(editionCounterparts(pages, sources, ['php'])).toEqual({});
  });
});
