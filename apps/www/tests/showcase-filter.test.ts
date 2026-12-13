import { expect, it } from 'vitest';
import { chipCount, filterShowcase } from '../showcase/filter.ts';

it('matches either category, requires every selected package, and intersects with search', () => {
  const ui = '@kirchdev/duxt-wiki';
  const api = '@kirchdev/duxt-api-reference';
  const sites = [
    { name: 'Docs A', category: 'library', packages: [ui, api] },
    { name: 'Docs B', category: 'library', packages: [ui] },
    { name: 'Docs C', category: 'framework', packages: [api, ui] },
    { name: 'Docs D', category: 'community', packages: [api, ui] },
    { name: 'Handbook', category: 'framework', packages: [api, ui] }
  ].map((site) => ({
    ...site,
    category: site.category as 'library' | 'framework' | 'community',
    website: 'https://example.com',
    official: false,
    description: ''
  }));
  expect(
    filterShowcase(sites, 'docs', [
      'category:library',
      'category:framework',
      ui,
      api
    ]).map(({ name }) => name)
  ).toEqual(['Docs A', 'Docs C']);
});

it('counts a kind or category chip as if it replaced its group, and a package chip on top', () => {
  const wiki = '@kirchdev/duxt-wiki';
  const sites = [
    { name: 'A', official: true, category: 'library', packages: [wiki] },
    { name: 'B', official: false, category: 'library', packages: [] },
    { name: 'C', official: false, category: 'framework', packages: [wiki] }
  ].map((site) => ({
    ...site,
    category: site.category as 'library' | 'framework',
    website: 'https://example.com',
    description: ''
  }));
  expect(chipCount(sites, '', ['official'], 'community')).toBe(2);
  expect(chipCount(sites, '', ['official'], 'official')).toBe(1);
  expect(chipCount(sites, '', ['category:library'], 'community')).toBe(1);
  expect(chipCount(sites, '', ['category:library'], 'category:framework')).toBe(
    1
  );
  expect(chipCount(sites, '', ['community'], wiki)).toBe(1);
});
