/**
 * The answer to a request under a release's former URL — see
 * `versionAliases`. Kept apart from it because the server middleware imports
 * this file, and must not pull the source resolver in with it.
 */

/** One former release prefix and the line prefix that replaced it. */
export interface DuxtVersionAlias {
  /** The release's own prefix, e.g. `/v0.17.1`. */
  from: string;
  /** The line's prefix, e.g. `/0.17.x`; empty for the default version. */
  to: string;
}

/**
 * Where a request for `path` goes, or nothing where it is under no former
 * release prefix. `locales` are the URL segments a locale adds (`de-DE` …);
 * the redirect keeps the reader's.
 */
export function versionAliasRedirect(
  path: string,
  aliases: readonly DuxtVersionAlias[],
  locales: readonly string[]
): string | undefined {
  const locale = locales.find(
    (code) => path === `/${code}` || path.startsWith(`/${code}/`)
  );
  const lead = locale ? `/${locale}` : '';
  const rest = path.slice(lead.length) || '/';

  for (const alias of aliases) {
    if (rest !== alias.from && !rest.startsWith(`${alias.from}/`)) continue;
    return `${lead}${alias.to}${rest.slice(alias.from.length)}` || '/';
  }

  return undefined;
}

/**
 * The `Location` for a request URL, query string included. Split at the
 * FIRST `?` only: everything after it is the query.
 */
export function versionAliasLocation(
  url: string,
  aliases: readonly DuxtVersionAlias[],
  locales: readonly string[]
): string | undefined {
  const at = url.indexOf('?');
  const path = at === -1 ? url : url.slice(0, at);
  const query = at === -1 ? '' : url.slice(at);
  const target = versionAliasRedirect(path, aliases, locales);

  return target && `${target}${query === '?' ? '' : query}`;
}
