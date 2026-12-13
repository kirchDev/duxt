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

function group(chip: Chip) {
  if (chip === 'official' || chip === 'community') return 'kind';
  return chip.startsWith('category:') ? 'category' : 'package';
}

/**
 * How many sites a chip would show. Kinds and categories widen within their
 * group, so a chip counts against the other groups only; packages narrow, so
 * a package chip counts against every other selected chip.
 */
export function chipCount<T extends ShowcaseSite>(
  sites: readonly T[],
  search: string,
  chips: readonly Chip[],
  chip: Chip
): number {
  const own = group(chip);
  const others = chips.filter(
    (other) => other !== chip && (own === 'package' || group(other) !== own)
  );
  return filterShowcase(sites, search, [...others, chip]).length;
}
