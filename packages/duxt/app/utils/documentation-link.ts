import { isInside } from './version-paths';

/**
 * Resolve a documentation path as the reader will see it.
 *
 * Markdown paths normally belong to the source that contains them. `~/` is the
 * explicit escape hatch: it starts at the website root so one source can name
 * a page served by another source without hard-coding its own prefix. A source
 * can declare individual legacy paths that already meant the website root.
 */
export function resolveDocumentationPath(
  path: string,
  prefix: string,
  rootLinks?: readonly string[]
): string {
  if (path.startsWith('~/')) return path.slice(1);
  if (rootLinks?.includes(path)) return path;

  return prefix && !isInside(path, prefix) ? `${prefix}${path}` : path;
}
