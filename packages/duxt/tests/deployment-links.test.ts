import { describe, expect, it } from 'vitest';
import { docsOrigin, remoteDocsLink } from '../app/utils/deployment-links';

const origin = 'https://docs.example.test';

describe('links to a separate docs deployment', () => {
  it('accepts an HTTP(S) origin with an optional trailing slash', () => {
    expect(docsOrigin(`${origin}/`)).toBe(origin);
    expect(docsOrigin('http://docs.example.test:3144')).toBe(
      'http://docs.example.test:3144'
    );
  });

  it.each([
    '',
    '/docs',
    'ftp://example.test',
    `${origin}/guide`,
    `${origin}?x=1`,
    'https://user@example.test'
  ])('rejects invalid origin %j with a configuration hint', (value) => {
    expect(() => docsOrigin(value)).toThrow('NUXT_PUBLIC_DUXT_DOCS_ORIGIN');
  });

  it('uses the current locale for an unlocalized path and retains address details', () => {
    expect(
      remoteDocsLink(origin, '/guide?q=Vue#install', '/de-DE', [
        'de-DE',
        'fr-FR'
      ])
    ).toBe(`${origin}/de-DE/guide?q=Vue#install`);
  });

  it('keeps explicit locale prefixes, anchors and unrelated external URLs', () => {
    const link = (to: string) =>
      remoteDocsLink(origin, to, '/de-DE', ['de-DE', 'fr-FR']);
    expect(link('/fr-FR/guide#install')).toBe(`${origin}/fr-FR/guide#install`);
    expect(link('/?search=1')).toBe(`${origin}/de-DE?search=1`);
    expect(link('#install')).toBe('#install');
    expect(link('//cdn.example.test/logo.svg')).toBe(
      '//cdn.example.test/logo.svg'
    );
    expect(link('https://elsewhere.example.test')).toBe(
      'https://elsewhere.example.test'
    );
  });
});
