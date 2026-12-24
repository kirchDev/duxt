import { describe, expect, it } from 'vitest';
import { literalHits, searchesLiterally } from '../app/utils/literal-search';

const section = (title: string, content: string, level = 2) => ({
  id: `/${title}`,
  title,
  titles: [],
  level,
  content
});

describe('searchesLiterally', () => {
  it.each([
    '検索',
    'カタカナ',
    '搜索',
    '搜尋',
    '색인',
    'ค้นหา',
    'खोज',
    'فهرس',
    'חיפוש'
  ])('looks up %s as written', (term) =>
    expect(searchesLiterally(term)).toBe(true)
  );
  it.each([
    'search',
    'Übersicht',
    'индекс',
    'ευρετήριο',
    'tìm kiếm',
    '2.4',
    '、',
    ''
  ])('leaves "%s" to the full-text index', (term) =>
    expect(searchesLiterally(term)).toBe(false)
  );
});

describe('literalHits', () => {
  it.each([
    ['ja', '図書館', '東京都の図書館でも利用できます。'],
    ['zh-CN', '索引', '全文搜索索引由所有页面生成。'],
    ['zh-TW', '軟體', '圖書館也可以使用這個軟體。'],
    ['ko', '색인', '전문검색색인은 모든 페이지에서 만들어집니다.'],
    ['th', 'ห้องสมุด', 'สร้างจากทุกหน้าห้องสมุดก็ใช้งานได้'],
    ['hi', 'सूचकांक', 'पूर्ण-पाठ खोज सूचकांक सभी पेजों से बनता है।'],
    ['ar', 'فهرس', 'يُبنى الفهرس من كل الصفحات.']
  ])('finds a word inside a %s sentence', (_, term, content) => {
    expect(literalHits([section('x', content)], term, 5)).toHaveLength(1);
  });

  it('tells apart Hindi words that share only their consonants', () => {
    expect(literalHits([section('x', 'खीज')], 'खोज', 5)).toEqual([]);
  });

  it('ranks pages, then headings, then mentions, and honours the limit', () => {
    const found = [
      section('a', '検索'),
      section('検索 b', ''),
      section('検索 c', '', 1)
    ];
    expect(literalHits(found, '検索', 5).map((hit) => hit.title)).toEqual([
      '検索 c',
      '検索 b',
      'a'
    ]);
    expect(literalHits(found, '検索', 1)).toHaveLength(1);
  });

  it('wants every part of a mixed term, in any case', () => {
    const found = [section('Nuxt', '検索の設定'), section('Vue', '検索')];
    expect(literalHits(found, 'nuxt 検索', 5).map((hit) => hit.title)).toEqual([
      'Nuxt'
    ]);
  });
});
