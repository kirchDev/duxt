import { expect, it } from 'vitest';
import {
  chipCount,
  filterGallery,
  type GalleryChip
} from '../../../packages/duxt-gallery/app/utils/gallery-filter.ts';

const category = (value: string): GalleryChip => ({ facet: 'category', value });
const classification = (value: string): GalleryChip => ({
  facet: 'official',
  value
});
const companion = (value: string): GalleryChip => ({
  facet: 'packages',
  value
});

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
    kind: 'website',
    website: 'https://example.com',
    official: false,
    description: ''
  }));
  expect(
    filterGallery(sites, 'docs', [
      category('library'),
      category('framework'),
      companion(ui),
      companion(api)
    ]).map(({ name }) => name)
  ).toEqual(['Docs A', 'Docs C']);
});

it('counts a classification or category chip as if it replaced its group, and a package chip on top', () => {
  const wiki = '@kirchdev/duxt-wiki';
  const sites = [
    { name: 'A', official: true, category: 'library', packages: [wiki] },
    { name: 'B', official: false, category: 'library', packages: [] },
    { name: 'C', official: false, category: 'framework', packages: [wiki] }
  ].map((site) => ({
    ...site,
    kind: 'website',
    website: 'https://example.com',
    description: ''
  }));
  expect(
    chipCount(
      sites,
      '',
      [classification('official')],
      classification('community')
    )
  ).toBe(2);
  expect(
    chipCount(
      sites,
      '',
      [classification('official')],
      classification('official')
    )
  ).toBe(1);
  expect(
    chipCount(sites, '', [category('library')], classification('community'))
  ).toBe(1);
  expect(
    chipCount(sites, '', [category('library')], category('framework'))
  ).toBe(1);
  expect(
    chipCount(sites, '', [classification('community')], companion(wiki))
  ).toBe(1);
});
