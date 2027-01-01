import { describe, expect, it } from 'vitest';
import { versionSwitchLink } from '../app/utils/version-paths';
import { linkCheckerSkipInspections } from '../build/config/link-checker';
import { checkerSource, inspect } from './fixtures/split-assembly';

const pages: Record<string, string[]> = {
  '/guide': ['setup', 'options'],
  '/de': ['start'],
  '/de/guide': ['einrichtung', 'granularität'],
  '/reference/a b': ['entry']
};

function check(link: string, fromPath = '/guide', trailingSlash = false) {
  return inspect({
    link,
    fromPath,
    role: '',
    ids: pages[fromPath],
    pageIds: (path: string) => pages[path],
    textContent: 'Documentation',
    siteConfig: { url: 'https://docs.example', trailingSlash },
    response: link.startsWith('#') ? null : { status: 200 },
    skipInspections: linkCheckerSkipInspections
  }).error.filter(({ name }) => name === 'missing-hash');
}

describe('LinkChecker fragments', () => {
  it('hands the rule the ids of every page the prerender wrote', () => {
    expect(checkerSource).toContain(
      'pageIds: (path) => refreshRoutes.has(path) ? void 0 : linkMap[path]?.ids'
    );
    expect(checkerSource).toContain('pageIds: context.pageIds,');
  });

  it.each([
    '/guide#setup',
    '/guide/#options',
    '#setup',
    '/guide?tab=cli#setup'
  ])('accepts %s, an id of the page itself', (link) => {
    expect(check(link)).toEqual([]);
  });

  it.each(['/guide#setpu', '#setpu'])(
    'rejects %s, which the page has no id for',
    (link) => {
      expect(check(link)).toEqual([
        expect.objectContaining({
          scope: 'error',
          message: 'No element with id "setpu" found.'
        })
      ]);
    }
  );

  it('compares a percent-encoded fragment with the text of the id', () => {
    expect(check('/de/guide#granularit%C3%A4t', '/de/guide')).toEqual([]);
    expect(check('#granularit%C3%A4t', '/de/guide')).toEqual([]);
    expect(check('/de/guide#granularit%C3%A4', '/de/guide')).toHaveLength(1);
    // Not an escape at all: compared as it stands.
    expect(check('/guide#100%')).toHaveLength(1);
  });

  it('holds a fragment into another page to the ids of that page', () => {
    expect(check('/de/guide#einrichtung')).toEqual([]);
    expect(check('/de/guide/#granularit%C3%A4t')).toEqual([]);
    expect(check('/reference/a%20b#entry')).toEqual([]);
    expect(check('/de/guide#setup')).toEqual([
      expect.objectContaining({
        scope: 'error',
        message: 'No element with id "setup" found.'
      })
    ]);
    expect(check('/guide#einrichtung', '/de/guide')).toHaveLength(1);
  });

  it('keeps the whole fragment after the first #', () => {
    for (const link of [
      '/guide#setup#bad',
      '#setup#bad',
      '/de/guide#setup#bad'
    ])
      expect(check(link)).toEqual([
        expect.objectContaining({
          scope: 'error',
          message: 'No element with id "setup#bad" found.'
        })
      ]);
  });

  it.each(['https://docs.example', '//docs.example'])(
    'holds a link that spells out the site as %s to the page it leads to',
    (site) => {
      expect(check(`${site}/de/guide#einrichtung`)).toEqual([]);
      expect(check(`${site}/guide/#setup`, '/de/guide')).toEqual([]);
      expect(check(`${site}/reference/a%20b?tab=cli#entry`)).toEqual([]);
      expect(check(`${site}/de/guide#setup`)).toEqual([
        expect.objectContaining({
          scope: 'error',
          message: 'No element with id "setup" found.'
        })
      ]);
      expect(check(`${site}/guide#setpu`)).toHaveLength(1);
    }
  );

  it('holds a fragment to the link as the page spells it', () => {
    // The checker suggests another spelling for text outside ASCII, and the
    // rules after that one read the suggestion.
    expect(check('/de/guide#granularität')).toEqual([]);
    expect(check('#granularität', '/de/guide')).toEqual([]);
    for (const link of [
      '/de/guide#granularitä',
      'https://docs.example/de/guide#granularitä',
      '/de/guide#einrichtung#ä'
    ])
      expect(check(link)).toHaveLength(1);
    expect(check('#granularitä', '/de/guide')).toHaveLength(1);
  });

  it.each([
    'https://docs.example:443',
    '//docs.example:443',
    'https://Docs.example'
  ])('reads %s as the site', (site) => {
    expect(check(`${site}/de/guide#einrichtung`)).toEqual([]);
    expect(check(`${site}/de/guide#setup`)).toEqual([
      expect.objectContaining({
        scope: 'error',
        message: 'No element with id "setup" found.'
      })
    ]);
  });

  it('resolves a link against the page that carries it', () => {
    expect(check('guide#einrichtung', '/de/guide')).toEqual([]);
    expect(check('guide#setup', '/de/guide')).toHaveLength(1);
    expect(check('../guide#setup', '/de/guide')).toEqual([]);
    expect(check('../guide#einrichtung', '/de/guide')).toHaveLength(1);
    expect(check('?tab=cli#setup')).toEqual([]);
    expect(check('?tab=cli#setpu')).toHaveLength(1);
    // A site that serves its pages with a trailing slash serves a folder.
    expect(check('guide#einrichtung', '/de', true)).toEqual([]);
    expect(check('guide#setup', '/de', true)).toHaveLength(1);
    expect(check('guide#einrichtung', '/de')).toHaveLength(1);
    expect(check('guide#setup', '/de')).toEqual([]);
  });

  it('takes the page a version switch left for no fragment', () => {
    // As the switch writes it when the other version lacks the page.
    const link = versionSwitchLink(
      '/guide/setup',
      '/guide',
      '/de/guide',
      new Set(['/de/guide/setup'])
    );
    expect(link).toBe('/de/guide#version-from=%2Fguide%2Fsetup');
    expect(check(link)).toEqual([]);
    // The rules before this one suggest another spelling for it.
    expect(check('/de/guide#version-from=%2Fgranularität')).toEqual([]);
    for (const other of [
      'version-from',
      'version-from=guide',
      'version-from=%2fguide',
      'from=%2Fguide',
      'einrichtung#version-from=%2Fguide',
      // A browser reads over these signs. The switch never writes them.
      'version-\nfrom=%2Fguide',
      'version-f\trom=%2Fguide',
      'version-from=\r%2Fguide'
    ])
      expect(check(`/de/guide#${other}`)).toHaveLength(1);
  });

  it('leaves a fragment alone where the prerender wrote no such page', () => {
    expect(check('/api/search#setpu')).toEqual([]);
    expect(check('https://other.example/guide#setpu')).toEqual([]);
  });

  it.each(['/guide#top', '#top', '/guide#', '#', '/de/guide#:~:text=Setup'])(
    'leaves %s alone, which names no id',
    (link) => {
      expect(check(link)).toEqual([]);
    }
  );
});
