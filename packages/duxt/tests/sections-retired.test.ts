import { describe, expect, it } from 'vitest';
import {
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
  generated: { slug: 'releases', versioning: 'global' as const }
};

const pages = [
  { path: '/releases', collection: changelog.collection },
  { path: '/releases/v1-0-0', collection: changelog.collection },
  { path: '/guide', collection: 'docs_main' }
];

describe('retired per-version sections (#220)', () => {
  it('lists the per-version prefixes of a version-neutral section', () => {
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
      {
        from: '/v1.x/releases',
        to: '/releases',
        pages: ['/releases', '/releases/v1-0-0']
      },
      {
        from: '/v0.x/releases',
        to: '/releases',
        pages: ['/releases', '/releases/v1-0-0']
      }
    ]);
  });

  it('leaves per-version sections, other repositories and other editions alone', () => {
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
            generated: { slug: 'api', versioning: 'per-version' as const }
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

  const retired = [
    {
      from: '/v1.x/releases',
      to: '/releases',
      pages: ['/releases', '/releases/v1-0-0']
    }
  ];

  it.each([
    ['/v1.x/releases', '/releases'],
    ['/v1.x/releases/', '/releases'],
    ['/v1.x/releases/v1-0-0', '/releases/v1-0-0'],
    // A release the section does not have lands on the overview.
    ['/v1.x/releases/v9-9-9', '/releases'],
    // The reader's locale is kept.
    ['/de/v1.x/releases/v1-0-0', '/de/releases/v1-0-0'],
    ['/de/v1.x/releases', '/de/releases']
  ])('sends %s to %s', (path, target) => {
    expect(retiredSectionRedirect(path, retired, ['de'])).toBe(target);
  });

  it.each(['/releases', '/v1.x/guide', '/v1.x/releases-notes', '/de/guide'])(
    'leaves %s alone',
    (path) => {
      expect(retiredSectionRedirect(path, retired, ['de'])).toBeUndefined();
    }
  );
});
