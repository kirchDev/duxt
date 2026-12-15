import { expect, it } from 'vitest';
import {
  chipCount,
  filterGallery,
  type GalleryChip
} from '../app/utils/gallery-filter.ts';

const entries = [
  {
    name: 'Hammer',
    kind: 'tool',
    category: 'work',
    official: true,
    description: 'Manage builds',
    packages: ['build', 'files']
  },
  {
    name: 'Saw',
    kind: 'tool',
    category: 'work',
    official: false,
    description: 'Cut build outputs',
    packages: ['build']
  },
  {
    name: 'Manual',
    kind: 'project',
    category: 'learn',
    official: true,
    description: 'Read about builds',
    packages: ['files']
  }
];

it('filters kinds independently of official and category and requires every selected package', () => {
  const selected: GalleryChip[] = [
    { facet: 'kind', value: 'tool' },
    { facet: 'kind', value: 'project' },
    { facet: 'official', value: 'official' },
    { facet: 'category', value: 'work' },
    { facet: 'packages', value: 'build' },
    { facet: 'packages', value: 'files' }
  ];
  expect(
    filterGallery(entries, 'BUILD', selected).map(({ name }) => name)
  ).toEqual(['Hammer']);
  expect(
    chipCount(entries, 'build', selected, { facet: 'kind', value: 'project' })
  ).toBe(0);
});
