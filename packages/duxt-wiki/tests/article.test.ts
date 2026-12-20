import { expect, it } from 'vitest';
import { wikiNavboxGroups, wikiCategoryName } from '../article';

it('uses real category names for virtual URLs', () => {
  expect(wikiCategoryName('game-modes', ['Game modes', 'Other'])).toBe(
    'Game modes'
  );
  expect(wikiCategoryName('unknown', ['Game modes'])).toBeUndefined();
});

it('groups category members under their child categories, retaining direct members', () => {
  const page = (path: string, title: string, categories: string[]) => ({
    collection: 'wiki',
    path,
    title,
    categories,
    aliases: [],
    links: []
  });
  const pages = [
    page('/wiki/guide', 'Guide', ['Games']),
    page('/wiki/category/modes', 'Modes', ['Games']),
    page('/wiki/fast', 'Fast', ['Modes'])
  ];
  expect(
    wikiNavboxGroups(pages, 'Games').map((g) => [
      g.title,
      g.pages.map((p) => p.title)
    ])
  ).toEqual([
    ['Games', ['Guide']],
    ['Modes', ['Fast']]
  ]);
});
