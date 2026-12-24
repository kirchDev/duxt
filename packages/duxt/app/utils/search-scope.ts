import { otherChineseScript, type DuxtFallbackLocale } from './locale-script';
import {
  isInsidePrefix,
  sourcesForRoute,
  type DuxtResolvedSource
} from '../../build/sources/sources-resolve';

/** A source as a search meets it. */
export type DuxtSearchSource = DuxtResolvedSource & {
  /**
   * The original in the Chinese script the reader does not read. What it finds
   * is given as one link per page, under the page's own title: a heading, an
   * excerpt or an anchor would be text in that script. The provider layers read
   * this too, so none of them needs the rule itself.
   */
  linkOnly?: true;
};

/** Select the editions participating in site-wide search. */
export function searchSources(
  sources: DuxtResolvedSource[],
  current: DuxtResolvedSource | undefined,
  locale?: string,
  fallbackLocale?: DuxtFallbackLocale
): DuxtSearchSource[] {
  const reader = locale ?? current?.locale;
  // In the edition being read, a per-version artefact follows the version
  // being read (#198): reading Go v1 docs searches Go's v1 API, not its
  // default. Without editions the other artefacts keep their default.
  const reading = (entry: DuxtResolvedSource) =>
    Boolean(
      current?.edition &&
      entry.edition === current.edition &&
      entry.version !== undefined &&
      entry.version === current.version
    );
  // Current collection first, then the reading version, then the default.
  const rank = (entry: DuxtResolvedSource) =>
    (current && entry.collection === current.collection ? 4 : 0) +
    (reading(entry) ? 2 : 0) +
    (entry.isDefault ? 1 : 0);
  const byArtefact = new Map<string, DuxtResolvedSource>();
  for (const entry of sources) {
    const key = JSON.stringify([entry.repo, entry.generated?.declaration]);
    const chosen = byArtefact.get(key);
    if (!chosen || rank(entry) > rank(chosen)) byArtefact.set(key, entry);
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
        reader,
        sources.filter((entry) => entry.prefix === edition.prefix),
        fallbackLocale
      )
    )
    .map((entry) =>
      reader && entry.locale && otherChineseScript(entry.locale, reader)
        ? { ...entry, linkOnly: true }
        : entry
    );
}

/**
 * The sources a search in one edition may reach (#198): that edition's and
 * every source of no edition, such as a shared changelog. All of them when
 * the reader widened the scope, or when the page is in no edition. Shared by
 * the core search and the provider layers, which replace `useDuxtSearch`.
 *
 * Within the edition the version being read is a FILTER, not a preference:
 * the scope chip names it, so an artefact only the default version has — an
 * API section Go v1 never had — is not searched from a Go v1 page.
 * Version-neutral sources of the edition stay.
 */
export function editionPool<T extends { edition?: string; version?: string }>(
  sources: readonly T[],
  edition: string | undefined,
  widened: boolean,
  version?: string
): T[] {
  if (!edition || widened) return [...sources];
  return sources.filter(
    (entry) =>
      !entry.edition ||
      (entry.edition === edition &&
        (version === undefined ||
          entry.version === undefined ||
          entry.version === version))
  );
}

/**
 * The edition the reader is in, or none (#198). `sourcesForRoute` hands the
 * landing page of a site whose every source is prefixed the FIRST source, so
 * the header has navigation to draw; that is a fallback, not an edition, and
 * search there stays unscoped. Only a route inside the source's prefix is.
 */
export function readingEdition(
  source: { edition?: string; prefix: string } | undefined,
  path: string
): string | undefined {
  if (!source?.edition) return undefined;
  return !source.prefix || isInsidePrefix(path, source.prefix)
    ? source.edition
    : undefined;
}
