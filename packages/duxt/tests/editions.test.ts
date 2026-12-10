import { describe, expect, it } from 'vitest';
import {
  editionRedirectRules,
  recordEditions,
  resolveEditions
} from '../build/sources/editions';
import type { DuxtSource } from '../build/sources/sources-resolve';
import { resolveSources } from '../build/sources/sources-resolve';

const sources: DuxtSource[] = [
  {
    repo: 'acme/framework',
    path: 'docs',
    slug: 'php',
    refs: ['main', 'v13.0.0']
  },
  { repo: 'acme/framework-go', path: 'docs', slug: 'go' },
  { repo: 'acme/framework-rs', path: 'docs', slug: 'rust' }
];

const editions = {
  label: 'Language',
  items: [
    { source: 'php', label: 'PHP', icon: 'vscode-icons:file-type-php' },
    { source: 'go', label: 'Go', icon: 'vscode-icons:file-type-go' },
    { source: 'rust', label: 'Rust', icon: 'vscode-icons:file-type-rust' }
  ]
};

describe('resolveEditions', () => {
  it('answers nothing for a site without editions', () => {
    expect(resolveEditions(sources, undefined)).toEqual([]);
  });

  it('lists the edition slugs in the order the site wrote them', () => {
    expect(resolveEditions(sources, editions)).toEqual(['php', 'go', 'rust']);
  });

  it('rejects an edition naming no source', () => {
    expect(() =>
      resolveEditions(sources, {
        items: [...editions.items, { source: 'swift', label: 'Swift' }]
      })
    ).toThrow(/edition "swift" names no source/);
  });

  it('rejects a source listed twice', () => {
    expect(() =>
      resolveEditions(sources, {
        items: [
          { source: 'php', label: 'PHP' },
          { source: 'go', label: 'Go' },
          { source: 'php', label: 'PHP again' }
        ]
      })
    ).toThrow(/source "php" is listed twice/);
  });

  it('rejects an edition whose source has no slug of its own', () => {
    // `framework-go` is the segment the repository name would give, but a
    // derived segment moves the moment a second source arrives — an edition
    // has to name a segment the site claimed.
    expect(() =>
      resolveEditions(
        [sources[0]!, { repo: 'acme/framework-go', path: 'docs' }],
        {
          items: [
            { source: 'php', label: 'PHP' },
            { source: 'framework-go', label: 'Go' }
          ]
        }
      )
    ).toThrow(/source "framework-go" has no `slug`/);
  });

  // Review of #203, round 2: two repositories claiming one slug are two
  // sources, and an edition is one of them — which, the site has to say.
  it('rejects an edition whose slug is claimed by sources from two repositories', () => {
    expect(() =>
      resolveEditions(
        [
          { repo: 'acme/php-app', path: 'docs', slug: 'php', version: 'v1' },
          { repo: 'other/php-sdk', path: 'docs', slug: 'php', version: 'v2' }
        ],
        { items: [{ source: 'php', label: 'PHP' }] }
      )
    ).toThrow(/"php" is claimed by sources from more than one repository/);
  });

  it('accepts one repository declared once per version, and tags every collection', () => {
    const declared: DuxtSource[] = [
      { repo: 'acme/framework', path: 'docs/v1', slug: 'php', version: 'v1' },
      { repo: 'acme/framework', path: 'docs/v2', slug: 'php', version: 'v2' },
      { repo: 'acme/go', path: 'docs', slug: 'go' }
    ];
    const resolved = recordEditions(
      resolveSources(declared),
      resolveEditions(declared, {
        items: [
          { source: 'php', label: 'PHP' },
          { source: 'go', label: 'Go' }
        ]
      })
    );
    expect(resolved.map((entry) => [entry.prefix, entry.edition])).toEqual([
      ['/php', 'php'],
      ['/php/v2', 'php'],
      ['/go', 'go']
    ]);
  });

  it('offers the local checkout and a release of its repository in the same edition', () => {
    const declared: DuxtSource[] = [
      {
        path: 'docs',
        slug: 'php',
        version: 'dev',
        status: 'upcoming',
        origin: { repo: 'acme/framework', ref: 'dev', path: 'docs' }
      },
      {
        repo: 'acme/framework',
        path: 'docs',
        slug: 'php',
        refs: [{ tag: 'v13.0.0' }]
      }
    ];
    const resolved = recordEditions(
      resolveSources(declared),
      resolveEditions(declared, { items: [{ source: 'php', label: 'PHP' }] })
    );

    expect(resolved).toMatchObject([
      { edition: 'php', prefix: '/php', version: 'dev', status: 'upcoming' },
      { edition: 'php', prefix: '/php/v13.0.0', version: 'v13.0.0' }
    ]);
  });

  it('accepts a local-only edition with different origins', () => {
    expect(
      resolveEditions(
        [
          { path: 'docs/v1', slug: 'php', origin: { repo: 'acme/php-app' } },
          { path: 'docs/v2', slug: 'php', origin: { repo: 'other/php-sdk' } },
          { path: 'docs/v3', slug: 'php' }
        ],
        { items: [{ source: 'php', label: 'PHP' }] }
      )
    ).toEqual(['php']);
  });

  it.each([
    { origin: undefined, conflict: 'this repository' },
    { origin: { repo: 'other/php-sdk' }, conflict: 'other/php-sdk' }
  ])(
    'rejects a mixed edition whose checkout belongs to $conflict',
    ({ origin, conflict }) => {
      expect(() =>
        resolveEditions(
          [
            { path: 'docs', slug: 'php', origin },
            {
              repo: 'acme/php-app',
              path: 'docs',
              slug: 'php',
              origin: { repo: 'other/php-sdk' }
            }
          ],
          { items: [{ source: 'php', label: 'PHP' }] }
        )
      ).toThrow(
        `sources from more than one repository (${conflict}, acme/php-app)`
      );
    }
  );

  it('rejects a list of groups: one group of editions per site', () => {
    expect(() =>
      resolveEditions(sources, [editions] as unknown as typeof editions)
    ).toThrow(/one group of editions per site/);
  });

  it('rejects an empty group and an item without a label', () => {
    expect(() => resolveEditions(sources, { items: [] })).toThrow(
      /at least one item/
    );
    expect(() =>
      resolveEditions(sources, {
        items: [{ source: 'php' } as unknown as (typeof editions.items)[0]]
      })
    ).toThrow(/edition "php" has no `label`/);
  });
});

describe('recordEditions', () => {
  it('records each source edition on every collection it serves', () => {
    const resolved = recordEditions(
      resolveSources(sources),
      resolveEditions(sources, editions)
    );

    expect(
      resolved.map((entry) => [entry.prefix, entry.edition, entry.isDefault])
    ).toEqual([
      ['/php', 'php', true],
      ['/php/v13.0.0', 'php', false],
      ['/go', 'go', true],
      ['/rust', 'rust', true]
    ]);
  });

  it('leaves a source outside the group, and a site without editions, alone', () => {
    const mixed: DuxtSource[] = [...sources, { path: 'docs', slug: 'guide' }];
    const resolved = recordEditions(
      resolveSources(mixed),
      resolveEditions(mixed, editions)
    );
    expect(resolved.at(-1)!.edition).toBeUndefined();

    const plain = recordEditions(resolveSources([{ path: 'docs' }]), []);
    expect(plain[0]).not.toHaveProperty('edition');
  });

  // Review of #203: a repository whose derived segment equals an edition's
  // slug is not that edition. Only the source that DECLARED the slug is.
  it('tags the source that claimed the slug, not one whose repo segment matches it', () => {
    const declared: DuxtSource[] = [
      { path: 'docs', slug: 'php', version: 'v1' },
      { repo: 'acme/php', path: 'docs', version: 'v2' },
      { repo: 'acme/go', path: 'docs', slug: 'go' }
    ];
    const resolved = recordEditions(
      resolveSources(declared),
      resolveEditions(declared, {
        items: [
          { source: 'php', label: 'PHP' },
          { source: 'go', label: 'Go' }
        ]
      })
    );

    expect(
      resolved.map((entry) => [entry.prefix, entry.repository, entry.edition])
    ).toEqual([
      ['/php', undefined, 'php'],
      ['/php/v2', 'acme/php', undefined],
      ['/go', 'acme/go', 'go']
    ]);
  });
});

describe('editionRedirectRules', () => {
  const pages = [
    { path: '/php', edition: 'php' },
    { path: '/php/installation', edition: 'php' },
    { path: '/php/v13.0.0/installation', edition: 'php' },
    { path: '/go/installation', edition: 'go' }
  ];

  it('sends an unprefixed URL to the same path in the main edition', () => {
    const rules = editionRedirectRules(pages, ['php', 'go'], []);

    expect(rules).toEqual({
      '/installation': {
        redirect: { to: '/php/installation', statusCode: 301 }
      },
      '/v13.0.0/installation': {
        redirect: { to: '/php/v13.0.0/installation', statusCode: 301 }
      }
    });
  });

  it('leaves the site root to the landing page', () => {
    expect(editionRedirectRules(pages, ['php', 'go'], [])).not.toHaveProperty(
      '/'
    );
  });

  it('writes one rule per locale that appears in a URL', () => {
    const rules = editionRedirectRules(
      [{ path: '/php/installation', edition: 'php' }],
      ['php', 'go'],
      ['de']
    );

    expect(rules['/de/installation']).toEqual({
      redirect: { to: '/de/php/installation', statusCode: 301 }
    });
  });

  it('never redirects a path another page is served at', () => {
    const rules = editionRedirectRules(
      [...pages, { path: '/installation', edition: undefined }],
      ['php', 'go'],
      []
    );

    expect(rules).not.toHaveProperty('/installation');
  });

  // Review of #203: a main-edition page whose path, without the main prefix,
  // starts with another edition's slug would otherwise take that edition's
  // URL — `/go/reference` sent to PHP because Go has no page there.
  it("never claims a URL under another edition's prefix", () => {
    const rules = editionRedirectRules(
      [
        { path: '/php/go', edition: 'php' },
        { path: '/php/go/reference', edition: 'php' },
        { path: '/php/rust/reference', edition: 'php' },
        { path: '/php/gopher', edition: 'php' }
      ],
      // Rust has no page at all: a sparse or empty edition still owns its prefix.
      ['php', 'go', 'rust'],
      ['de']
    );

    expect(Object.keys(rules).sort()).toEqual(['/de/gopher', '/gopher']);
  });

  // Review of #203, round 2: a page at `/php/mcp` must not take `/mcp` from
  // the MCP server — nor any other route the site serves.
  it('never redirects a path a server route answers', () => {
    const rules = editionRedirectRules(
      [
        '/php/mcp',
        '/php/mcp/deeplink',
        '/php/.well-known/mcp/x',
        '/php/api/5',
        '/php/api/5/more',
        '/php/install'
      ].map((path) => ({ path, edition: 'php' })),
      ['php'],
      ['de'],
      ['/mcp', '/mcp/deeplink', '/.well-known/mcp/**', '/api/:id']
    );

    // Only the unprefixed URL is a server route; its locale variants are
    // ordinary page URLs and still redirect.
    expect(Object.keys(rules).sort()).toEqual([
      '/api/5/more',
      '/de/.well-known/mcp/x',
      '/de/api/5',
      '/de/api/5/more',
      '/de/install',
      '/de/mcp',
      '/de/mcp/deeplink',
      '/install'
    ]);
  });

  it('writes nothing without a main edition', () => {
    expect(editionRedirectRules(pages, [], [])).toEqual({});
  });
});
