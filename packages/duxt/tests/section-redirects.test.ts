import { describe, expect, it } from 'vitest';
import type { CachedPage } from '../build/content/content-cache';
import {
  sectionDestinations,
  sectionRedirects
} from '../build/content/section-redirects';
import { duxtManifest } from '../build/sections/sections-resolve';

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

it('opens the first navigable page of a versioned folder, through nested folders', () => {
  const overview = {
    rawbody:
      'A short introduction.\n\nA note on the order.\n\n::page-cards\n::\n'
  };
  const pages = [
    page('/v0.5/guides', '3.guides/index', overview),
    page('/v0.5/guides/hidden', '3.guides/0.hidden', { navigation: false }),
    page('/v0.5/guides/private/entry', '3.guides/1.private/1.entry'),
    page('/v0.5/guides/private/.navigation', '3.guides/1.private/.navigation', {
      navigation: false
    }),
    page('/v0.5/guides/setup/install', '3.guides/2.setup/1.install'),
    page('/v0.5/guides/finish', '3.guides/3.finish'),
    page('/v0.5/how-to', '4.how-to/index', { rawbody: 'An actual tutorial.' }),
    page('/v0.5/how-to/task', '4.how-to/1.task'),
    page('/v0.5', 'index', overview)
  ];

  expect(sectionDestinations(pages, '/v0.5')).toEqual({
    '/v0.5/guides': '/v0.5/guides/setup/install',
    '/v0.5/guides/setup': '/v0.5/guides/setup/install'
  });
});

it('uses navigation ranking and leaves standalone index pages available', () => {
  const pages = [
    page('/guides', '3.guides/index', { rawbody: '- [Start](/guides/start)' }),
    page('/guides/finish', '3.guides/1.finish', { navigationRank: 20 }),
    page('/guides/start', '3.guides/2.start', { navigationRank: 10 }),
    page('/about', '4.about/index', { rawbody: '::page-cards\n::' })
  ];

  expect(sectionDestinations(pages, '')).toEqual({
    '/guides': '/guides/start'
  });
});

describe('an index that is an article in one language', () => {
  const cards = { rawbody: '::page-cards\n::' };
  const version = (collection: string, metadata: Record<string, unknown>) =>
    [
      page('/topic', 'topic/index', metadata),
      page('/topic/inside', 'topic/inside')
    ].map((entry) => ({ ...entry, collection }));
  const redirects = (
    original: string,
    pages: CachedPage[],
    fallback?: string,
    codes = ['zh-CN', 'zh-TW', 'en-GB', 'de-DE']
  ) => {
    const sources = duxtManifest([{ path: 'docs', locales: codes }], {
      defaultLocale: original
    });
    return Object.keys(
      sectionRedirects(
        pages,
        sources,
        [],
        codes.filter((code) => code !== original),
        original,
        fallback
      )
    ).sort();
  };

  it.each([
    ['zh-CN', 'zh-TW'],
    ['zh-TW', 'zh-CN']
  ])('stays a page where %s falls back to it for %s', (original, reader) => {
    const pages = [
      ...version('docs', cards),
      ...version('docs_en_GB', { rawbody: 'An actual article.' })
    ];
    // The language the original is in keeps its redirect, whatever the
    // fallback, and so does one that ends at the original.
    expect(redirects(original, pages, 'en-GB')).toEqual(['/topic']);
    expect(redirects(original, pages, 'de-DE')).toEqual([
      '/de-DE/topic',
      '/topic'
    ]);
    expect(redirects(original, version('docs', cards), 'en-GB')).toContain(
      `/${reader}/topic`
    );
  });

  it('redirects while every version is an overview', () => {
    const pages = [...version('docs', cards), ...version('docs_en_GB', cards)];
    expect(redirects('zh-CN', pages, 'en-GB')).toEqual([
      '/de-DE/topic',
      '/en-GB/topic',
      '/topic',
      '/zh-TW/topic'
    ]);
  });

  it('goes by the translations first on a site without Chinese', () => {
    const pages = [
      ...version('docs', cards),
      ...version('docs_de_DE', { rawbody: 'An actual article.' })
    ];
    expect(
      redirects('en-GB', pages, undefined, ['en-GB', 'de-DE', 'fr-FR'])
    ).toEqual(['/fr-FR/topic', '/topic']);
  });
});
