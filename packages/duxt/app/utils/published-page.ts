const published = new Map<string, Promise<Set<string>>>();

/**
 * Whether a collection has a page at this path.
 *
 * Every page asks this about itself in every other version, to link to the same
 * page there. The content of a prerender is fixed, so there each collection is
 * read once for all its paths. A server asks for the one path: its content can
 * be replaced while it runs.
 */
export async function publishesPage(
  collection: string,
  path: string
): Promise<boolean> {
  const query = queryCollection(collection as DuxtCollectionArg);
  if (!import.meta.prerender)
    return !!(await query.path(path).select('path').first());

  let paths = published.get(collection);
  if (!paths) {
    paths = query
      .select('path')
      .all()
      .then((pages) => new Set(pages.map((page) => page.path)));
    published.set(collection, paths);
    // The next page asks again rather than inheriting the failure.
    paths.catch(() => published.delete(collection));
  }

  // As `query.path()` reads it.
  return (await paths).has(path.replace(/\/$/, '') || '/');
}
