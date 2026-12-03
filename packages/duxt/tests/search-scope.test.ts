import { describe, expect, it, vi } from 'vitest';
import { wwwSearchConfig } from './fixtures/www-search-config';
import { duxtManifest } from '../build/sections/sections-resolve';
import { searchSources } from '../app/utils/search-scope';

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

it('includes the real www Terraform, API and release sources from getting-started', () => {
  const config = wwwSearchConfig();
  const sources = config.manifest;
  const current = sources.find((entry) => entry.collection === 'docs');
  const active = searchSources(sources, current, 'en-GB');
  const established = new Set([
    'demo',
    'demo/terraform',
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
      '/demo',
      '/demo/terraform',
      '/releases',
      '/extension-fixture/fixture-section',
      '/extension-fixture/inherited-layer-section',
      '/extension-fixture/release-urls',
      '/demo/openapi',
      '/demo/bruno',
      '/demo/changelog',
      '/demo/changelog-flat',
      ...additional
    ].sort()
  );
  expect(
    active.find((entry) => entry.generated?.type === 'openapi')?.version
  ).toBe('v3.x');
}, 15_000);
