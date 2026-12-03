import { describe, expect, it } from 'vitest';
import {
  isLiteralPath,
  pageRedirectRules,
  redirectRules
} from '../modules/redirects';

describe('redirectRules', () => {
  it('resolves an old URL against the page own source prefix', () => {
    // The frontmatter says `/old/url`; the site serves the page at
    // `/duxt/guide`, so the rule has to be written at `/duxt/old/url`.
    const rules = redirectRules(
      [{ path: '/duxt/guide', prefix: '/duxt', redirectFrom: ['/old/url'] }],
      []
    );

    expect(rules['/duxt/old/url']).toEqual({
      redirect: { to: '/duxt/guide', statusCode: 301 }
    });
  });

  it('writes one rule per locale that appears in a URL', () => {
    const rules = redirectRules(
      [{ path: '/guide', prefix: '', redirectFrom: ['/old'] }],
      ['de-DE']
    );

    expect(Object.keys(rules).sort()).toEqual(['/de-DE/old', '/old']);
    expect(rules['/de-DE/old']!.redirect.to).toBe('/de-DE/guide');
  });

  it('leaves an entry that already carries the prefix alone', () => {
    const rules = redirectRules(
      [{ path: '/duxt/guide', prefix: '/duxt', redirectFrom: ['/duxt/old'] }],
      []
    );

    expect(Object.keys(rules)).toEqual(['/duxt/old']);
  });

  it('refuses to redirect a page to itself', () => {
    const rules = redirectRules(
      [{ path: '/guide', prefix: '', redirectFrom: ['/guide'] }],
      []
    );

    expect(rules).toEqual({});
  });
});

/**
 * Route rules match by pattern, so a pattern in a page's frontmatter would be a
 * rule over every URL it matches — written by whoever may edit that page.
 */
describe('isLiteralPath', () => {
  it.each(['/old', '/old/url', '/old/', '/v1.2/guide', '/a-b_c'])(
    'accepts %j',
    (path) => {
      expect(isLiteralPath(path)).toBe(true);
    }
  );

  it.each([
    'old',
    '/**',
    '/api/**',
    '/:slug',
    '/a/:id/b',
    '/a/../mcp',
    '/./a',
    '//evil.test',
    '/a//b',
    '/a\\b'
  ])('refuses %j', (path) => {
    expect(isLiteralPath(path)).toBe(false);
  });

  it('writes no rule for a pattern a page names', () => {
    const rules = redirectRules(
      [{ path: '/guide', prefix: '', redirectFrom: ['/**', '/:slug', '/old'] }],
      []
    );

    expect(Object.keys(rules)).toEqual(['/old']);
  });
});

describe('pageRedirectRules', () => {
  const sources = [
    { collection: 'docs_php', prefix: '/php', edition: 'php' },
    { collection: 'docs_go', prefix: '/go', edition: 'go' }
  ];

  it('adds the main edition unprefixed URLs beside each redirectFrom', () => {
    const rules = pageRedirectRules(
      [
        { path: '/php/install', collection: 'docs_php', content: {} },
        {
          path: '/go/setup',
          collection: 'docs_go',
          content: { redirectFrom: ['/old-setup'] }
        }
      ],
      sources,
      ['php', 'go'],
      []
    );

    expect(rules).toEqual({
      '/install': { redirect: { to: '/php/install', statusCode: 301 } },
      '/go/old-setup': { redirect: { to: '/go/setup', statusCode: 301 } }
    });
  });

  it("lets a page's own redirectFrom win over the edition redirect", () => {
    const rules = pageRedirectRules(
      [
        { path: '/php/install', collection: 'docs_php', content: {} },
        // A source at the root, outside the group, whose page used to live
        // at `/install` — the same path the main edition would claim.
        {
          path: '/guide',
          collection: 'docs',
          content: { redirectFrom: ['/install'] }
        }
      ],
      [...sources, { collection: 'docs', prefix: '' }],
      ['php', 'go'],
      []
    );

    expect(rules['/install']!.redirect.to).toBe('/guide');
  });

  it('writes only redirectFrom rules on a site without editions', () => {
    const rules = pageRedirectRules(
      [{ path: '/guide', collection: 'docs', content: {} }],
      [{ collection: 'docs', prefix: '' }],
      [],
      []
    );

    expect(rules).toEqual({});
  });
});
