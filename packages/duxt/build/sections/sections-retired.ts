/**
 * The URLs a version-neutral section used to have inside each version (#220).
 *
 * A changelog was published per version from 0d0eae8 to #220 —
 * `/v2.x/releases` beside `/v2.x/guides` — and is now built once, at the
 * default version's prefix. The per-version URLs are linked from old pages,
 * search results and bookmarks, so they answer with a 301 rather than a 404:
 * a release page to the same release, anything else under the section to its
 * overview. The changelog is append-only, so the default copy holds every
 * release an older copy did; the overview fallback is for what it does not
 * — an upcoming branch's unreleased entry, a mistyped release.
 *
 * Computed over data so it can be tested; `modules/redirects.ts` hands it the
 * manifest and the content cache, `server/middleware/retired-sections.ts`
 * answers from it.
 */

/** One retired prefix, the section that replaced it, and that section's pages. */
export interface DuxtRetiredSection {
  /** The per-version URL prefix that no longer serves, e.g. `/v2.x/releases`. */
  from: string;
  /** The version-neutral section's prefix, e.g. `/releases`. */
  to: string;
  /** The pages the section serves, as paths under `to`. */
  pages: string[];
  /**
   * Pages something else still serves under `from` — never redirected. A
   * retired prefix is inferred, and a real page there wins over the guess.
   */
  kept: string[];
}

interface ManifestEntry {
  prefix: string;
  collection: string;
  repo?: string;
  slug?: string;
  edition?: string;
  version?: string;
  isDefault?: boolean;
  isDefaultLocale?: boolean;
  generated?: {
    type: string;
    slug: string;
    versioning: 'global' | 'per-version';
    retired?: string[];
  };
}

/**
 * Only the CHANGELOG was ever per version and is no longer (#220). Another
 * global type never had a URL inside a version, so nothing of its is retired,
 * and a page at `/v1/status` stays a page.
 */
const MIGRATED = 'changelog';

export function retiredSections(
  sources: readonly ManifestEntry[],
  pages: readonly { path: string; collection: string }[]
): DuxtRetiredSection[] {
  const retired: DuxtRetiredSection[] = [];
  const served = new Set(sources.map((source) => source.prefix));
  const seen = new Set<string>();

  for (const section of sources) {
    if (section.generated?.type !== MIGRATED) continue;
    if (section.generated.versioning !== 'global') continue;
    if (section.isDefaultLocale === false) continue;

    const own = pages
      .filter((page) => page.collection === section.collection)
      .map((page) => page.path);
    // Nothing built — the overview the redirects would land on does not
    // exist, so none is installed. (The type requires its file, so a build
    // only gets here when the artefact produced no pages at all.)
    if (!own.includes(section.prefix)) continue;

    const slug = section.generated.slug;
    const base = section.prefix.slice(0, -(slug.length + 1));

    // The versions the source still has, where the docs beside it are
    // versioned by refs or by sources of their own …
    const inferred = sources
      .filter(
        (version) =>
          !version.generated &&
          version.version &&
          !version.isDefault &&
          version.isDefaultLocale !== false &&
          (version.repo ?? '') === (section.repo ?? '') &&
          // The same SOURCE, not only the same repository: duxt.app reads its
          // documentation and its demo out of one repository, and the demo's
          // versions never had a `/demo/v2.x/releases`.
          (version.slug ?? '') === (section.slug ?? '') &&
          version.edition === section.edition &&
          version.prefix !== base
      )
      .map((version) => `${version.prefix}/${slug}`);

    // … and the ones only the declaration knew, for a generated-only source.
    for (const from of [...inferred, ...(section.generated.retired ?? [])]) {
      // Something still serves the prefix — a section of its own — or an
      // earlier entry already recorded it, so it is not retired twice.
      if (from === section.prefix || served.has(from) || seen.has(from)) {
        continue;
      }
      seen.add(from);
      retired.push({
        from,
        to: section.prefix,
        pages: own,
        kept: pages
          .map((page) => page.path)
          .filter((path) => path === from || path.startsWith(`${from}/`))
      });
    }
  }

  return retired;
}

/**
 * Where a request for `path` goes, or nothing where it is not under a retired
 * prefix. `locales` are the URL segments a locale adds (`de-DE` …); the
 * redirect keeps the reader's.
 */
export function retiredSectionRedirect(
  path: string,
  retired: readonly DuxtRetiredSection[],
  locales: readonly string[],
  reserved: readonly string[] = []
): string | undefined {
  // A live server handler under a retired prefix answers itself — a feed at
  // `/v1/releases/feed.json` is not a changelog page (review of #220, round
  // 2). `reserved` is the route list the edition redirects already respect.
  if (reserved.some((route) => routeMatches(route, path))) return undefined;

  const locale = locales.find(
    (code) => path === `/${code}` || path.startsWith(`/${code}/`)
  );
  const lead = locale ? `/${locale}` : '';
  const rest = path.slice(lead.length).replace(/\/+$/, '') || '/';

  for (const section of retired) {
    if (rest !== section.from && !rest.startsWith(`${section.from}/`)) continue;
    if (section.kept.includes(rest) || section.kept.includes(path)) return;

    const target = `${section.to}${rest.slice(section.from.length)}`;
    const page = section.pages.includes(target) ? target : section.to;

    return `${lead}${page}` || '/';
  }

  return undefined;
}

/**
 * The `Location` for a request URL, query string included, or nothing where
 * the path is not retired. Split at the FIRST `?` only: everything after it is
 * the query, a nested `?` in a parameter's value included (review of #220,
 * round 4).
 */
export function retiredSectionLocation(
  url: string,
  retired: readonly DuxtRetiredSection[],
  locales: readonly string[],
  reserved: readonly string[] = []
): string | undefined {
  const at = url.indexOf('?');
  const path = at === -1 ? url : url.slice(0, at);
  const query = at === -1 ? '' : url.slice(at);
  const target = retiredSectionRedirect(path, retired, locales, reserved);

  return target && `${target}${query === '?' ? '' : query}`;
}

/**
 * Nitro's route pattern against a path — `editions.ts`' `routeMatches`, kept
 * here because the server middleware imports this file and must not pull the
 * source resolver in with it.
 */
function routeMatches(route: string, path: string): boolean {
  const pattern = route.split('/').filter(Boolean);
  const segments = path.split('/').filter(Boolean);

  for (const [index, part] of pattern.entries()) {
    if (part === '**' || part.startsWith('**:')) return true;
    const segment = segments[index];
    if (segment === undefined) return false;
    if (part.startsWith(':') || part === '*') continue;
    if (part !== segment) return false;
  }
  return pattern.length === segments.length;
}
