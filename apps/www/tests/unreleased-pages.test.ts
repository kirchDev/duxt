import { describe, expect, it } from 'vitest';
import { unreleasedPageRules } from '../modules/unreleased-pages';

const released = { collection: 'docs', path: '/writing/pages' };

describe('unreleasedPageRules', () => {
  it('leads a page only main has to main, in every language', () => {
    expect(
      unreleasedPageRules(
        [released, { collection: 'docs_main', path: '/main/about' }],
        ['de-DE']
      )
    ).toEqual({
      '/about': { redirect: { to: '/main/about', statusCode: 302 } },
      '/de-DE/about': {
        redirect: { to: '/de-DE/main/about', statusCode: 302 }
      }
    });
  });

  it('leaves a released page and the root alone', () => {
    expect(
      unreleasedPageRules(
        [
          released,
          { collection: 'docs_main', path: '/main' },
          { collection: 'docs_main', path: '/main/writing/pages' }
        ],
        ['de-DE']
      )
    ).toEqual({});
  });

  it('prefers main over the checkout', () => {
    const rules = unreleasedPageRules(
      [
        { collection: 'docs_checkout', path: '/checkout/about' },
        { collection: 'docs_checkout', path: '/checkout/sources/versions' },
        { collection: 'docs_main', path: '/main/about' }
      ],
      []
    );
    expect(rules['/about']!.redirect.to).toBe('/main/about');
    expect(rules['/sources/versions']!.redirect.to).toBe(
      '/checkout/sources/versions'
    );
  });
});
