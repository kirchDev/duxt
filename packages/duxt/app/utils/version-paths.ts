/**
 * Which source serves a path, and how to move a path between versions.
 *
 * Pure functions, deliberately: every version bug this layer has had came from
 * prefix arithmetic done inline in a component, where it could only be checked
 * by clicking. `/workflows/v0.7.0` starts with `/workflows` as well, so taking
 * the *first* matching prefix said "main" while reading the tag — and swapping
 * versions then appended instead of replacing, turning /workflows/v0.7.0 into
 * /workflows/v0.7.0/v0.7.0 on every click.
 */

/** The source whose prefix the path is inside. Longest prefix wins. */
export function sourceForPath<T extends { prefix: string }>(
  path: string,
  sources: readonly T[]
): T | undefined {
  return (
    [...sources]
      .sort((a, b) => b.prefix.length - a.prefix.length)
      .find((source) => !source.prefix || isInside(path, source.prefix)) ??
    sources.find((source) => !source.prefix)
  );
}

/**
 * Is `path` inside `prefix`?
 *
 * Segment-aware: `/workflows-old` is not inside `/workflows`, though it starts
 * with it.
 */
export function isInside(path: string, prefix: string): boolean {
  if (!prefix) return true;

  return path === prefix || path.startsWith(`${prefix}/`);
}

/**
 * The same page in another version.
 *
 * Strips the current version's prefix and applies the target's, so a page keeps
 * its place instead of dropping the reader at the version's root.
 */
export function versionPath(
  path: string,
  from: string | undefined,
  to: string,
  overview = false
): string {
  if (overview) return to || '/';

  const rest =
    from && from !== '/' && isInside(path, from)
      ? path.slice(from.length)
      : path;
  const target = to === '/' ? '' : to;

  return `${target}${rest}` || '/';
}

/** Batch server reads, while the browser loads edition dumps one at a time. */
export async function missingTargets(
  targets: string[],
  serves: (target: string) => boolean | Promise<boolean>,
  parallel: boolean
): Promise<string[]> {
  if (parallel) {
    const served = await Promise.all(targets.map((target) => serves(target)));
    return targets.filter((_, index) => !served[index]);
  }

  const missing: string[] = [];
  for (const target of targets) {
    if (!(await serves(target))) missing.push(target);
  }
  return missing;
}

/**
 * Where the switcher sends a reader who picks another version.
 *
 * The same page in that version, as `versionPath` answers — unless that page is
 * one the target never published — an API endpoint an older version did not
 * have, a page an edition renamed. `missing` holds the target paths known not
 * to exist, and such a pick lands at the target's own root rather than at a
 * 404.
 */
export function versionSwitchPath(
  path: string,
  from: string | undefined,
  to: string,
  missing: ReadonlySet<string>
): string {
  const target = versionPath(path, from, to);

  return missing.has(target) ? to || '/' : target;
}

/**
 * The hash of a switch that lost its page: the path the reader left, so the
 * page they land on can name it and link back. A hash, because the server never
 * sees one: the prerendered page and its canonical stay as they are.
 */
const VERSION_FROM = '#version-from=';

/** `versionSwitchPath` as a link, which says so when the page is missing. */
export function versionSwitchLink(
  path: string,
  from: string | undefined,
  to: string,
  missing: ReadonlySet<string>
): string {
  const target = versionSwitchPath(path, from, to, missing);

  return missing.has(versionPath(path, from, to))
    ? `${target}${VERSION_FROM}${encodeURIComponent(path)}`
    : target;
}

/** The path in such a hash, which the router has already decoded. */
export function versionSwitchedFrom(hash: string): string | undefined {
  if (!hash.startsWith(VERSION_FROM)) return undefined;
  const path = hash.slice(VERSION_FROM.length);

  return /^\/(?!\/)/.test(path) ? path : undefined;
}

/**
 * Re-exported so the app can auto-import it.
 *
 * The function itself lives beside the resolver, because that is where the
 * semver comparison it uses lives and where its tests are. `app/utils` is what
 * Nuxt scans for auto-imports, and `sources-resolve.ts` is plain logic with no
 * Node imports — the same property that lets `app.config.ts` read it.
 */
export { versionRelation } from '../../build/sources/sources-resolve';
