import type { Category, SiteEntry } from './entries.ts';

export type ShowcaseSite = Pick<
  SiteEntry,
  'name' | 'website' | 'description' | 'category' | 'official' | 'packages'
>;
export type Chip =
  | 'official'
  | 'community'
  | `category:${Category}`
  | `@kirchdev/duxt-${string}`;

export function filterShowcase<T extends ShowcaseSite>(
  sites: readonly T[],
  search: string,
  chips: readonly Chip[]
): T[] {
  const terms = search.trim().toLowerCase().split(/\s+/);
  const category = chips.filter((chip) => chip.startsWith('category:'));
  const kind = chips.filter(
    (chip) => chip === 'official' || chip === 'community'
  );
  const packages = chips.filter((chip) => chip.startsWith('@'));
  return sites.filter((site) => {
    const haystack = [
      site.name,
      site.website,
      site.description,
      site.category,
      ...site.packages
    ]
      .join(' ')
      .toLowerCase();
    return (
      terms.every((term) => haystack.includes(term)) &&
      (!kind.length ||
        kind.includes(site.official ? 'official' : 'community')) &&
      (!category.length || category.includes(`category:${site.category}`)) &&
      packages.every((name) => site.packages.includes(name))
    );
  });
}
