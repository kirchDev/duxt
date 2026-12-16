import { describe, expect, it } from 'vitest';
import { linkCheckerSkipInspections } from '../build/config/link-checker';
import { checkerSource, inspect } from './fixtures/split-assembly';

const pages: Record<string, string[]> = {
  '/guide': ['setup', 'options'],
  '/de/guide': ['einrichtung', 'granularität'],
  '/reference/a b': ['entry']
};

function check(link: string, fromPath = '/guide') {
  return inspect({
    link,
    fromPath,
    role: '',
    ids: pages[fromPath],
    pageIds: (path: string) => pages[path],
    textContent: 'Documentation',
    siteConfig: { url: 'https://docs.example' },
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
