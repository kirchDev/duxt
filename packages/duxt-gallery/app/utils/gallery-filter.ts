import type { GalleryEntryFields } from '../../build/entries.ts';

export type GalleryFacet = 'kind' | 'category' | 'official' | 'packages';
export interface GalleryChip {
  facet: GalleryFacet;
  value: string;
}

type Searchable = Pick<
  GalleryEntryFields,
  | 'kind'
  | 'name'
  | 'website'
  | 'description'
  | 'category'
  | 'official'
  | 'packages'
>;

export function filterGallery<T extends Searchable>(
  entries: readonly T[],
  search: string,
  chips: readonly GalleryChip[],
  searchKind = true
): T[] {
  const terms = search.trim().toLowerCase().split(/\s+/);
  const values = (facet: GalleryFacet) =>
    chips.filter((chip) => chip.facet === facet).map((chip) => chip.value);
  const kinds = values('kind');
  const categories = values('category');
  const official = values('official');
  const packages = values('packages');
  return entries.filter((entry) => {
    const haystack = [
      entry.name,
      entry.website,
      entry.description,
      entry.category,
      ...(searchKind ? [entry.kind] : []),
      ...entry.packages
    ]
      .join(' ')
      .toLowerCase();
    return (
      terms.every((term) => haystack.includes(term)) &&
      (!kinds.length || kinds.includes(entry.kind)) &&
      (!categories.length || categories.includes(entry.category ?? '')) &&
      (!official.length ||
        official.includes(entry.official ? 'official' : 'community')) &&
      packages.every((name) => entry.packages.includes(name))
    );
  });
}

/** A chip replaces its group in the count, except packages, which narrow it. */
export function chipCount<T extends Searchable>(
  entries: readonly T[],
  search: string,
  chips: readonly GalleryChip[],
  chip: GalleryChip,
  searchKind = true
): number {
  const others = chips.filter(
    ({ facet, value }) =>
      facet !== chip.facet || (facet === 'packages' && value !== chip.value)
  );
  return filterGallery(entries, search, [...others, chip], searchKind).length;
}
