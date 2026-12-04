/**
 * Content's `.navigation.yml` (#223) — a folder's sidebar title and icon —
 * lives in the page collection as a row of its own, at `<folder>/.navigation`.
 * It is not a page: no reader that lists, searches, feeds or serves pages may
 * see it. Each one filters through these, so the rule has one spelling.
 */

/** The last segment of such a row's path. */
export const NAVIGATION_META_SEGMENT = '.navigation';

/** A `LIKE` pattern for those rows, for a query's `NOT LIKE`. */
export const NAVIGATION_META_LIKE = `%/${NAVIGATION_META_SEGMENT}`;

/** Whether a row's path is a folder's `.navigation.yml` rather than a page. */
export function isNavigationMeta(path: string | undefined | null): boolean {
  return (
    !!path &&
    (path === `/${NAVIGATION_META_SEGMENT}` ||
      path.endsWith(`/${NAVIGATION_META_SEGMENT}`))
  );
}

/** The folder a `.navigation.yml` row describes: `/guides/.navigation` → `/guides`. */
export function navigationMetaFolder(path: string): string {
  return path.slice(0, -(NAVIGATION_META_SEGMENT.length + 1)) || '/';
}
