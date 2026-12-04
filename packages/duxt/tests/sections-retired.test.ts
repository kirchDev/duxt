import { describe, expect, it } from 'vitest';
import {
  retiredSectionLocation,
  retiredSectionRedirect,
  retiredSections
} from '../build/sections/sections-retired';

const docs = (prefix: string, version: string, isDefault: boolean) => ({
  prefix,
  collection: `docs_${version}`,
  repo: 'acme/docs',
  version,
  isDefault,
  isDefaultLocale: true
});

const changelog = {
  prefix: '/releases',
  collection: 'docs_main_releases',
  repo: 'acme/docs',
  isDefault: true,
  isDefaultLocale: true,
  generated: {
    type: 'changelog',
    slug: 'releases',
    versioning: 'global' as const
  }
};

const pages = [
  { path: '/releases', collection: changelog.collection },
  { path: '/releases/v1-0-0', collection: changelog.collection },
  { path: '/guide', collection: 'docs_main' }
];

const own = ['/releases', '/releases/v1-0-0'];

describe('retired per-version changelogs (#220)', () => {
  it('lists the per-version prefixes a changelog had beside versioned docs', () => {
    const retired = retiredSections(
      [
        docs('', 'main', true),
        docs('/v1.x', 'v1.x', false),
        docs('/v0.x', 'v0.x', false),
        changelog
      ],
      pages
    );

    expect(retired).toEqual([
      { from: '/v1.x/releases', to: '/releases', pages: own, kept: [] },
      { from: '/v0.x/releases', to: '/releases', pages: own, kept: [] }
    ]);
  });

  it('keeps the versions a generated-only declaration recorded', () => {
    // A `content: false` source has no docs entries to infer versions from;
    // its changelog declaration's own `versions` are all that knew them.
    const retired = retiredSections(
      [
        {
          ...changelog,
          prefix: '/demo/changelog',
          slug: 'demo',
          generated: {
            ...changelog.generated,
            slug: 'changelog',
            retired: ['/demo/v2.x/changelog', '/demo/v1.x/changelog']
          }
        }
      ],
      [{ path: '/demo/changelog', collection: changelog.collection }]
    );

    expect(retired.map((entry) => [entry.from, entry.to])).toEqual([
      ['/demo/v2.x/changelog', '/demo/changelog'],
      ['/demo/v1.x/changelog', '/demo/changelog']
    ]);
  });

  it('retires nothing for another global type, which never had version URLs', () => {
    // Review of #220: a global `status` section beside a real `/v1/status`.
    expect(
      retiredSections(
        [
          docs('', 'main', true),
          docs('/v1', 'v1', false),
          {
            ...changelog,
            prefix: '/status',
            generated: {
              ...changelog.generated,
              type: 'status',
              slug: 'status'
            }
          }
        ],
        [
          { path: '/status', collection: changelog.collection },
          { path: '/v1/status', collection: 'docs_v1' }
        ]
      )
    ).toEqual([]);
  });

  it('installs nothing where the changelog built no overview', () => {
    expect(
      retiredSections(
        [docs('', 'main', true), docs('/v1.x', 'v1.x', false), changelog],
        [{ path: '/guide', collection: 'docs_main' }]
      )
    ).toEqual([]);
  });

  it('leaves per-version sections, other repositories, sources and editions alone', () => {
    expect(
      retiredSections(
        [
          docs('', 'main', true),
          { ...docs('/other/v1.x', 'v1.x', false), repo: 'acme/other' },
          { ...docs('/go/v1.x', 'v1.x', false), edition: 'go' },
          { ...docs('/demo/v1.x', 'v1.x', false), slug: 'demo' },
          {
            ...changelog,
            prefix: '/api',
            generated: {
              ...changelog.generated,
              slug: 'api',
              versioning: 'per-version' as const
            }
          },
          changelog
        ],
        pages
      )
    ).toEqual([]);
  });

  it('does not retire a prefix something still serves', () => {
    expect(
      retiredSections(
        [
          docs('', 'main', true),
          docs('/v1.x', 'v1.x', false),
          { prefix: '/v1.x/releases', collection: 'own', repo: 'acme/other' },
          changelog
        ],
        pages
      ).map((entry) => entry.from)
    ).toEqual([]);
  });

  it('records a real page under a retired prefix as kept', () => {
    const [entry] = retiredSections(
      [docs('', 'main', true), docs('/v1.x', 'v1.x', false), changelog],
      [...pages, { path: '/v1.x/releases/notes', collection: 'docs_v1.x' }]
    );

    expect(entry!.kept).toEqual(['/v1.x/releases/notes']);
  });

  const retired = [
    {
      from: '/v1.x/releases',
      to: '/releases',
      pages: own,
      kept: ['/v1.x/releases/notes']
    }
  ];

  it.each([
    ['/v1.x/releases', '/releases'],
    ['/v1.x/releases/', '/releases'],
    ['/v1.x/releases/v1-0-0', '/releases/v1-0-0'],
    // A release the changelog does not have lands on the overview.
    ['/v1.x/releases/v9-9-9', '/releases'],
    // The reader's locale is kept.
    ['/de-DE/v1.x/releases/v1-0-0', '/de-DE/releases/v1-0-0'],
    ['/de-DE/v1.x/releases', '/de-DE/releases']
  ])('sends %s to %s', (path, target) => {
    expect(retiredSectionRedirect(path, retired, ['de-DE'])).toBe(target);
  });

  it('keeps the whole query string, a nested `?` included', () => {
    // Review of #220, round 4.
    expect(
      retiredSectionLocation(
        '/v1.x/releases/v1-0-0?return=/guide?tab=go&src=legacy',
        retired,
        []
      )
    ).toBe('/releases/v1-0-0?return=/guide?tab=go&src=legacy');
    expect(retiredSectionLocation('/v1.x/releases?', retired, [])).toBe(
      '/releases'
    );
    expect(retiredSectionLocation('/v1.x/releases', retired, [])).toBe(
      '/releases'
    );
    expect(
      retiredSectionLocation('/v1.x/guide?x=/v1.x/releases', retired, [])
    ).toBeUndefined();
  });

  it('leaves a path a live handler answers alone', () => {
    // Review of #220, round 2: a feed under a retired prefix.
    expect(
      retiredSectionRedirect(
        '/v1.x/releases/feed.json',
        retired,
        [],
        ['/v1.x/releases/feed.json']
      )
    ).toBeUndefined();
    expect(
      retiredSectionRedirect(
        '/v1.x/releases/feed/v2',
        retired,
        [],
        ['/v1.x/releases/feed/**']
      )
    ).toBeUndefined();
    // The handler takes only its own route: the rest still moves.
    expect(
      retiredSectionRedirect(
        '/v1.x/releases/v1-0-0',
        retired,
        [],
        ['/v1.x/releases/feed.json']
      )
    ).toBe('/releases/v1-0-0');
  });

  it.each([
    '/releases',
    '/v1.x/guide',
    '/v1.x/releases-notes',
    '/de-DE/guide',
    // A page something still serves wins over the inferred redirect.
    '/v1.x/releases/notes'
  ])('leaves %s alone', (path) => {
    expect(retiredSectionRedirect(path, retired, ['de-DE'])).toBeUndefined();
  });
});
