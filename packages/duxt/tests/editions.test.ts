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
});

describe('editionRedirectRules', () => {
  const pages = [
    { path: '/php', edition: 'php' },
    { path: '/php/installation', edition: 'php' },
    { path: '/php/v13.0.0/installation', edition: 'php' },
    { path: '/go/installation', edition: 'go' }
  ];

  it('sends an unprefixed URL to the same path in the main edition', () => {
    const rules = editionRedirectRules(pages, 'php', []);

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
    expect(editionRedirectRules(pages, 'php', [])).not.toHaveProperty('/');
  });

  it('writes one rule per locale that appears in a URL', () => {
    const rules = editionRedirectRules(
      [{ path: '/php/installation', edition: 'php' }],
      'php',
      ['de']
    );

    expect(rules['/de/installation']).toEqual({
      redirect: { to: '/de/php/installation', statusCode: 301 }
    });
  });

  it('never redirects a path another page is served at', () => {
    const rules = editionRedirectRules(
      [...pages, { path: '/installation', edition: undefined }],
      'php',
      []
    );

    expect(rules).not.toHaveProperty('/installation');
  });

  it('writes nothing without a main edition', () => {
    expect(editionRedirectRules(pages, undefined, [])).toEqual({});
  });
});
