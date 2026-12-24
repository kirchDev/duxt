import { describe, expect, it, vi } from 'vitest';
import { wwwSearchConfig } from './fixtures/www-search-config';
import { duxtManifest } from '../build/sections/sections-resolve';
import { editionPool, searchSources } from '../app/utils/search-scope';

// The API reference's section types live in their package (#129); these
// suites exercise the core with stand-ins of the same shape.
vi.mock('../build/config/duxt-contributions', async (importOriginal) =>
  (await import('./fixtures/stand-in-sections')).withStandInSections(
    await importOriginal()
  )
);

const manifest = duxtManifest([
  {
    path: 'docs',
    slug: 'guide',
    generated: [
      {
        type: 'openapi',
        path: 'api.yaml',
        label: 'API',
        versions: [{ version: 'v3' }, { version: 'v2' }]
      },
      {
        type: 'openapi',
        path: 'admin.yaml',
        label: 'Admin',
        versions: [{ version: 'v9' }, { version: 'v8' }]
      },
      { type: 'changelog', path: 'CHANGELOG.md', label: 'Releases' }
    ]
  },
  { repo: 'acme/other', path: 'other', slug: 'other', refs: ['main', 'v1'] }
]);

describe('site-wide search editions', () => {
  it('preserves documentation and each independently versioned generated declaration', () => {
    const current = manifest.find((entry) => entry.prefix === '/guide');
    expect(
      searchSources(manifest, current).map((entry) => entry.prefix)
    ).toEqual([
      '/guide',
      '/other',
      '/guide/api',
      '/guide/admin',
      '/guide/releases'
    ]);
  });
});

it('keeps the current API edition and other artefacts at their defaults', () => {
  const current = manifest.find((entry) => entry.prefix === '/guide/v2/api');
  expect(current).toBeDefined();
  expect(searchSources(manifest, current).map((entry) => entry.prefix)).toEqual(
    ['/guide/v2/api', '/guide', '/other', '/guide/admin', '/guide/releases']
  );
});

it('selects the page resolver language chain for every chosen edition', () => {
  const translated = duxtManifest([
    {
      repo: 'acme/docs',
      path: 'docs',
      locales: ['en', 'de', 'fr'],
      refs: ['main', 'v1']
    }
  ]);
  const current = translated.find(
    (entry) => entry.isDefault && entry.locale === 'de'
  );
  expect(
    searchSources(translated, current, 'de-AT', ['fr']).map(
      (entry) => entry.locale
    )
  ).toEqual(['de', 'fr', 'en']);
});

it.each([
  ['zh-TW', 'zh'],
  ['zh-TW', 'zh-CN'],
  ['zh-CN', 'zh-TW']
])('searches no %2$s translation for a %1$s reader', (reader, other) => {
  const searched = (locales: string[], fallback: string[]) =>
    searchSources(
      duxtManifest([{ path: 'docs', locales }], { defaultLocale: locales[0] }),
      undefined,
      reader,
      fallback
    ).map(({ locale }) => locale);

  expect(searched(['en-GB', other, reader], [other, 'en-GB'])).toEqual([
    reader,
    'en-GB'
  ]);
  // The original is reachable as a page, so it is found as one, last, and
  // marked as something to link and not to quote.
  expect(
    searchSources(
      duxtManifest([{ path: 'docs', locales: [other, 'en-GB'] }], {
        defaultLocale: other
      }),
      undefined,
      reader
    ).map(({ linkOnly }) => linkOnly)
  ).toEqual([undefined, true]);
  expect(searched([other, 'en-GB'], [other, 'en-GB'])).toEqual([
    'en-GB',
    other
  ]);
});

it('includes the real www reference fixtures and release sources from getting-started', () => {
  const config = wwwSearchConfig();
  const sources = config.manifest;
  const current = sources.find((entry) => entry.collection === 'docs');
  const active = searchSources(sources, current, 'en-GB');
  const established = new Set([
    'fixture-reference',
    'wiki',
    'page-types',
    'extension-fixture'
  ]);
  const additional = [
    ...new Set(
      (config.sources ?? []).flatMap((source) =>
        source.slug && !established.has(source.slug) ? [`/${source.slug}`] : []
      )
    )
  ];
  expect(active.map((entry) => entry.prefix).sort()).toEqual(
    [
      '',
      '/wiki',
      '/page-types',
      '/extension-fixture',
      '/fixture-reference',
      '/releases',
      '/extension-fixture/fixture-section',
      '/extension-fixture/inherited-layer-section',
      '/extension-fixture/release-urls',
      '/extension-fixture/shared-releases',
      '/fixture-reference/openapi',
      ...additional
    ].sort()
  );
  expect(
    active.find((entry) => entry.generated?.type === 'openapi')?.version
  ).toBe('v3.x');
}, 15_000);

// #198 review: in the edition being read, a per-version artefact follows the
// version being read, the term shared by both versions finding the old one.
describe('the reading version of an edition', () => {
  const source = (
    collection: string,
    prefix: string,
    version: string,
    isDefault: boolean,
    api = false,
    edition: string | undefined
  ) =>
    ({
      collection,
      prefix,
      version,
      isDefault,
      repo: 'go',
      edition,
      locale: undefined,
      isDefaultLocale: true,
      ...(api ? { generated: { declaration: 'api', slug: 'api' } } : {})
    }) as unknown as Parameters<typeof searchSources>[0][number];
  const go = (edition: string | undefined) => [
    source('go_docs_v2', '/go', 'v2', true, false, edition),
    source('go_docs_v1', '/go/v1', 'v1', false, false, edition),
    source('go_api_v2', '/go/api', 'v2', true, true, edition),
    source('go_api_v1', '/go/v1/api', 'v1', false, true, edition)
  ];

  it('searches the old version of every artefact from an old version page', () => {
    const sources = go('go');
    expect(
      searchSources(sources, sources[1]).map((entry) => entry.collection)
    ).toEqual(['go_docs_v1', 'go_api_v1']);
  });

  it('keeps the defaults from a default page', () => {
    const sources = go('go');
    expect(
      searchSources(sources, sources[0]).map((entry) => entry.collection)
    ).toEqual(['go_docs_v2', 'go_api_v2']);
  });

  it('searches no default-only artefact from an old version page', () => {
    const sources = go('go').filter((e) => e.collection !== 'go_api_v1');
    const pool = editionPool(sources, 'go', false, 'v1');
    expect(
      searchSources(pool, sources[1]).map((entry) => entry.collection)
    ).toEqual(['go_docs_v1']);
  });

  it('changes nothing on a site without editions', () => {
    const sources = go(undefined);
    expect(
      searchSources(sources, sources[1]).map((entry) => entry.collection)
    ).toEqual(['go_docs_v1', 'go_api_v2']);
  });
});

// #198 review round 2: an artefact only the default version has is not
// searched from an old version page; version-neutral sources stay.
describe('the scoped pool', () => {
  const sources = [
    { collection: 'go_docs_v2', edition: 'go', version: 'v2' },
    { collection: 'go_docs_v1', edition: 'go', version: 'v1' },
    { collection: 'go_api_v2', edition: 'go', version: 'v2' },
    { collection: 'go_changelog', edition: 'go' },
    { collection: 'php_docs', edition: 'php' },
    { collection: 'shared' }
  ];
  const names = (pool: typeof sources) => pool.map((entry) => entry.collection);

  it('keeps to the reading version and drops a default-only artefact', () => {
    expect(names(editionPool(sources, 'go', false, 'v1'))).toEqual([
      'go_docs_v1',
      'go_changelog',
      'shared'
    ]);
  });

  it('keeps the default version on a default page', () => {
    expect(names(editionPool(sources, 'go', false, 'v2'))).toEqual([
      'go_docs_v2',
      'go_api_v2',
      'go_changelog',
      'shared'
    ]);
  });

  it('reaches everything when widened or outside an edition', () => {
    expect(names(editionPool(sources, 'go', true, 'v1'))).toEqual(
      names(sources)
    );
    expect(names(editionPool(sources, undefined, false, 'v1'))).toEqual(
      names(sources)
    );
  });
});
