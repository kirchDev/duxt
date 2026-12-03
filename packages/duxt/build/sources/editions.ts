import type { DuxtResolvedSource, DuxtSource } from './sources-resolve';
import { repoSlug } from './sources-resolve';

/**
 * Editions: sources that are the SAME documentation in another language or
 * stack — PHP, Go and Rust for one framework. ADR-0015.
 *
 * An edition is not a new kind of source. It is an existing source, referenced
 * by the `slug` it already claims, and it keeps everything a source has: its own
 * URL prefix, versions and navigation. What the group adds is the knowledge that
 * these trees are alternatives of each other — what a switcher, counterpart
 * pages and edition-scoped search are built on.
 *
 * Plain logic, no Nuxt and no Content: `modules/config.ts` validates and records
 * at build time, and the tests read it without a build.
 */

/** One edition: a source, by its `slug`, and how the site names it. */
export interface DuxtEdition {
  /** The `slug` of the source this edition is. */
  source: string;
  /** What the switcher calls it: `PHP`, `Go`. */
  label: string | Record<string, string>;
  /** An icon name; a language is part of the stack, so `vscode-icons`. */
  icon?: string;
  /**
   * Where a page with no counterpart here, and no parent that has one, lands:
   * a path inside the edition. Defaults to the edition's start page (#194).
   */
  fallback?: string;
}

/** The site's one group of editions. */
export interface DuxtEditions {
  /** What the group is called: `Language`, `Platform`. */
  label?: string | Record<string, string>;
  /** The editions, in the order the switcher shows them. The first is the main one. */
  items: DuxtEdition[];
}

/**
 * Validate the group against the source list and answer the edition slugs, in
 * the order the site wrote them — the first is the main edition.
 *
 * Every rule fails the build rather than dropping an entry: an edition quietly
 * missing from the switcher is the failure nobody would notice until a reader
 * did.
 *
 * - ONE GROUP PER SITE. A list of groups would be a second axis (language ×
 *   platform), a cross product of collections no consumer needs yet.
 * - AN EDITION NAMES A SLUG THE SITE CLAIMED. A segment derived from the
 *   repository name moves the moment the list changes shape; an edition is an
 *   address, so it has to be one the site wrote down.
 * - A SOURCE IS ONE EDITION. Listed twice, the switcher would offer the same
 *   tree under two names.
 */
export function resolveEditions(
  sources: readonly DuxtSource[],
  editions: DuxtEditions | undefined
): string[] {
  if (editions === undefined || editions === null) return [];

  if (Array.isArray(editions) || typeof editions !== 'object')
    throw new Error(
      'duxt: `editions` is one group, not a list — one group of editions per site.'
    );

  if (!Array.isArray(editions.items) || !editions.items.length)
    throw new Error('duxt: `editions.items` needs at least one item.');

  const claimed = new Set(
    sources.map((source) => source.slug).filter(Boolean) as string[]
  );
  const derived = new Set(
    sources.filter((source) => !source.slug).map((source) => repoSlug(source))
  );
  const seen = new Set<string>();

  return editions.items.map((item) => {
    const slug = item?.source;

    if (typeof slug !== 'string' || !slug)
      throw new Error(
        'duxt: every entry of `editions.items` needs a `source` — the `slug` of a source.'
      );

    if (!claimed.has(slug))
      throw new Error(
        derived.has(slug)
          ? `duxt: the source "${slug}" has no \`slug\`. An edition names a ` +
              `source by the slug it claims; give that source \`slug: '${slug}'\`.`
          : `duxt: the edition "${slug}" names no source. Each ` +
              '`editions.items[].source` is the `slug` of an entry in `sources`.'
      );

    // A slug is a claim per declaration, so two repositories can each make it
    // — `acme/php-app` at `/php` and `other/php-sdk` at `/php/v2`. Those are
    // two sources, and an edition is one source; guessing which one would
    // quietly tag the other (review of #203). One repository declared once per
    // version is one source and stays allowed.
    const repositories = new Set(
      sources
        .filter((source) => source.slug === slug)
        .map((source) => source.repo ?? '')
    );
    if (repositories.size > 1)
      throw new Error(
        `duxt: the edition "${slug}" is ambiguous: "${slug}" is claimed by ` +
          'sources from more than one repository ' +
          `(${[...repositories].map((repo) => repo || 'this repository').join(', ')}). ` +
          'An edition is one source; give the others a slug of their own.'
      );

    if (seen.has(slug))
      throw new Error(
        `duxt: the source "${slug}" is listed twice in \`editions.items\`. ` +
          'A source is one edition.'
      );
    seen.add(slug);

    const label = item.label;
    if (
      !label ||
      (typeof label !== 'string' &&
        (typeof label !== 'object' || !Object.keys(label).length))
    )
      throw new Error(
        `duxt: the edition "${slug}" has no \`label\` — the name the switcher shows.`
      );

    if (item.fallback !== undefined && typeof item.fallback !== 'string')
      throw new Error(
        `duxt: the edition "${slug}" has a \`fallback\` that is not a path.`
      );

    return slug;
  });
}

/**
 * Record each collection's edition on the manifest.
 *
 * Matched on `slug`, the one the source DECLARED, which the resolver carries
 * onto every collection the source serves — each version, each language, each
 * generated section. Never on `repo`: that segment is also derived from a
 * repository name, so `acme/php` without a slug resolves to the segment `php`
 * as well, and is not the PHP edition (review of #203).
 * A site without editions gets back the very entries it passed in.
 */
export function recordEditions<T extends Pick<DuxtResolvedSource, 'slug'>>(
  resolved: T[],
  slugs: readonly string[]
): (T & { edition?: string })[] {
  if (!slugs.length) return resolved;

  const editions = new Set(slugs);
  for (const entry of resolved as (T & { edition?: string })[]) {
    if (entry.slug && editions.has(entry.slug)) entry.edition = entry.slug;
  }
  return resolved;
}

type Rule = { redirect: { to: string; statusCode: 301 } };

/**
 * A URL without an edition prefix, sent to the same path in the main edition.
 *
 * Every edition is served under its own prefix, the first one included, so no
 * tree reads as the primary one. That leaves every URL a site served before it
 * added editions — and every link written without the prefix — pointing at
 * nothing. Each page of the main edition therefore answers its unprefixed path
 * with a 301, the way laravel.com sends `/docs/…` to the PHP edition.
 *
 * Literal paths, one per page, never a pattern: `/**` would be a rule over
 * `/mcp`, `llms.txt` and every other route. A path another page is served at
 * keeps that page, and the site root stays the landing page's.
 *
 * ONLY URLS WITHOUT AN EDITION PREFIX. A main-edition page at
 * `/php/go/reference` would otherwise send `/go/reference` to PHP wherever Go
 * has no page there — and Go's prefix is Go's, sparse or empty as it may be.
 * So `editions` is the whole group, in order, the first being the main one.
 *
 * NOR A URL A SERVER ROUTE ANSWERS. A route rule runs before every handler, so
 * a main-edition page at `/php/mcp` would have sent `/mcp` — the MCP server —
 * to the page (review of #203). `reserved` is every route the site's server
 * serves, as Nitro writes it: `/mcp`, `/api/:id`, `/.well-known/**`.
 */
export function editionRedirectRules(
  pages: readonly { path: string; edition?: string }[],
  editions: readonly string[],
  locales: readonly string[],
  reserved: readonly string[] = []
): Record<string, Rule> {
  const rules: Record<string, Rule> = {};
  const main = editions[0];
  if (!main) return rules;

  const served = new Set(pages.map((page) => page.path));
  const prefix = `/${main}`;
  const prefixed = (path: string) =>
    editions.some(
      (slug) => path === `/${slug}` || path.startsWith(`/${slug}/`)
    );

  for (const page of pages) {
    if (page.edition !== main || !page.path.startsWith(`${prefix}/`)) continue;

    const from = page.path.slice(prefix.length);
    if (served.has(from) || prefixed(from)) continue;

    for (const locale of ['', ...locales]) {
      const at = locale ? `/${locale}${from}` : from;
      const to = locale ? `/${locale}${page.path}` : page.path;
      if (reserved.some((route) => routeMatches(route, at))) continue;
      rules[at] ??= { redirect: { to, statusCode: 301 } };
    }
  }

  return rules;
}

/**
 * Does a Nitro route pattern answer `path`? A `:param` or `*` segment takes
 * any one segment, `**` the rest of the path — the two forms Nitro writes for
 * a file's `[param]` and `[...rest]`.
 */
export function routeMatches(route: string, path: string): boolean {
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
