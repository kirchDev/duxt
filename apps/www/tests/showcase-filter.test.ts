import { expect, it } from 'vitest';
import { filterShowcase } from '../showcase/filter.ts';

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
