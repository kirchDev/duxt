import {
  sourcesForRoute,
  type DuxtResolvedSource
} from '../../build/sources/sources-resolve';

/** Select the editions participating in site-wide search. */
export function searchSources(
  sources: DuxtResolvedSource[],
  current: DuxtResolvedSource | undefined,
  locale?: string,
  fallbackLocale?: string | string[]
): DuxtResolvedSource[] {
  const byArtefact = new Map<string, DuxtResolvedSource>();
  for (const entry of sources) {
    const key = JSON.stringify([entry.repo, entry.generated?.declaration]);
    const chosen = byArtefact.get(key);
    if (entry.collection === current?.collection) {
      byArtefact.set(key, entry);
      continue;
    }
    // Only with a current source: without one, an empty slot's `undefined`
    // collection matched `current?.collection` and skipped every entry.
    if (current && chosen?.collection === current.collection) continue;
    if (!chosen || (entry.isDefault && !chosen.isDefault))
      byArtefact.set(key, entry);
  }
  return [...byArtefact.values()]
    .sort((a, b) =>
      a.collection === current?.collection
        ? -1
        : b.collection === current?.collection
          ? 1
          : 0
    )
    .flatMap((edition) =>
      sourcesForRoute(
        edition.prefix,
        locale ?? current?.locale,
        sources.filter((entry) => entry.prefix === edition.prefix),
        fallbackLocale
      )
    );
}

/**
 * The sources a search in one edition may reach (#198): that edition's and
 * every source of no edition, such as a shared changelog. All of them when
 * the reader widened the scope, or when the page is in no edition. Shared by
 * the core search and the provider layers, which replace `useDuxtSearch`.
 */
export function editionPool<T extends { edition?: string }>(
  sources: readonly T[],
  edition: string | undefined,
  widened: boolean
): T[] {
  if (!edition || widened) return [...sources];
  return sources.filter((entry) => !entry.edition || entry.edition === edition);
}
