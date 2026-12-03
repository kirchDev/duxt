import { existsSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Nuxt } from '@nuxt/schema';
import { readDuxtBuildConfig } from '../build/config/duxt-app-config';
import {
  duxtManifest,
  duxtSectionTypes
} from '../build/sections/sections-resolve';
import { resolveLatestRefs } from '../build/sources/sources-git';
import { readContentCache } from '../build/content/content-cache';
import {
  editionRedirectRules,
  recordEditions,
  resolveEditions
} from '../build/sources/editions';

/**
 * `redirectFrom` in a page's frontmatter, turned into route rules.
 *
 * A moved page is the one kind of broken link a documentation site creates for
 * itself, and the fix has always lived outside the site — an nginx rule, a
 * Netlify `_redirects`, a Cloudflare list — written by whoever deploys it and
 * never by whoever moved the page. Putting it in the frontmatter puts it in the
 * same commit as the move.
 *
 * The layer is also the only thing that CAN solve it once. An old URL has to be
 * redirected under every prefix the page is served at — the repository segment,
 * the version segment and the locale segment — and only the resolved manifest
 * knows which of those exist. A consumer writing the rule by hand would have to
 * rediscover that scheme for every page.
 */
/**
 * The redirect tables the server reads, kept OUT of the runtime config.
 *
 * They used to sit under `runtimeConfig.duxt` — 713 keys on duxt.app, most of
 * them whole URL paths. Nitro copies the runtime config for every request
 * `useRuntimeConfig(event)` is called on, and @nuxtjs/i18n calls it on every
 * request; for each key it derives an environment variable name character by
 * character and reads `process.env` twice. That came to roughly a third of
 * the time a page took to render, for tables that are build output and that
 * no environment variable may override. A virtual module costs nothing per
 * request.
 *
 * One object per build, filled by this module and by the content-bundles
 * module after it, and serialised only when Nitro bundles `#duxt/redirects`.
 */
export interface DuxtRedirectTables {
  /** The paths whose rule this module wrote — see the devtools panel. */
  redirects: string[];
  /** Those rules, for a server that answers them itself. */
  imageRedirects: Record<string, { redirect: { to: string; statusCode: 301 } }>;
  /** Every path some route rule claims — see the content-bundles plugin. */
  redirectOverrides: string[];
}

export function duxtRedirectTables(nuxt: Nuxt): DuxtRedirectTables {
  const holder = nuxt as Nuxt & { _duxtRedirectTables?: DuxtRedirectTables };
  return (holder._duxtRedirectTables ??= {
    redirects: [],
    imageRedirects: {},
    redirectOverrides: []
  });
}

export default function duxtRedirects(_options: unknown, nuxt: Nuxt) {
  const tables = duxtRedirectTables(nuxt);

  nuxt.options.build.templates.push({
    filename: 'types/duxt-redirects.d.ts',
    write: true,
    getContents: () =>
      `declare module '#duxt/redirects' { const tables: { redirects: string[]; imageRedirects: Record<string, { redirect: { to: string; statusCode: 301 } }>; redirectOverrides: string[] }; export default tables; }\n`
  });
  nuxt.hook('prepare:types', ({ references }) => {
    references.push({
      path: join(nuxt.options.buildDir, 'types/duxt-redirects.d.ts')
    });
  });

  const layerDir = fileURLToPath(new URL('..', import.meta.url));

  const dirs = [
    ...nuxt.options._layers.flatMap((entry) => [
      entry.config.rootDir,
      entry.config.srcDir
    ]),
    layerDir
  ].filter(Boolean) as string[];

  const config = readDuxtBuildConfig(dirs);
  const declared = resolveLatestRefs(config?.sources ?? [{ path: 'docs' }]);
  const editions = resolveEditions(declared, config?.editions);
  const sources = recordEditions(
    duxtManifest(
      declared,
      config?.sourceOptions ?? {},
      duxtSectionTypes(config?.sectionTypes)
    ),
    editions
  );

  // `nitro:config` rather than `build:done`: route rules are read when Nitro is
  // configured, and Content has filled the cache by then (it parses in its own
  // `modules:done` listener, which runs earlier).
  nuxt.hook('nitro:config', (nitro) => {
    // Registered before anything can return: the readers import it whether
    // or not this site has a single redirect. Read lazily, at bundle time, so
    // what the content-bundles module adds later is in it.
    nitro.virtual = {
      ...nitro.virtual,
      '#duxt/redirects': () => `export default ${JSON.stringify(tables)};`
    };

    const pages = readContentCache(
      nuxt,
      sources.map((source) => source.collection)
    );

    if (!pages?.length) return;

    const rules = pageRedirectRules(
      pages,
      sources,
      editions,
      localeSegments(nuxt),
      reservedRoutes(nuxt, nitro.handlers)
    );

    if (!Object.keys(rules).length) return;

    // Which of the shipped rules are the layer's own, recorded because nothing
    // in a route rule says who wrote it. The devtools panel reads the rules
    // back out of the running server rather than recomputing them — the honest
    // source, and the reason it also lists foreign ones: @nuxtjs/sitemap ships
    // `/sitemap.xml` the moment a site has more than one sitemap, and a reader
    // debugging a moved page should not have to wonder which rules are theirs.
    //
    // Taken BEFORE the merge below and filtered by what was already claimed:
    // an existing rule wins, so a path someone else had is not ours to own.
    const owned = Object.keys(rules).filter(
      (path) => !nitro.routeRules?.[path]
    );

    nitro.routeRules = { ...rules, ...nitro.routeRules };
    tables.redirects = owned;
    tables.imageRedirects = Object.fromEntries(
      owned.map((path) => [path, rules[path]!])
    );
  });
}

/**
 * Every redirect the pages themselves decide: each page's `redirectFrom`, and
 * the unprefixed URLs of the main edition (`editionRedirectRules`).
 *
 * One function for the build and for `duxt content pack`, so a content bundle
 * redirects exactly what a full build would. A page's own `redirectFrom` wins,
 * spread last: it names a URL that page used to have, which is more specific
 * than "the same path in the main edition".
 */
export function pageRedirectRules(
  pages: readonly {
    path: string;
    collection: string;
    content: { redirectFrom?: unknown };
  }[],
  sources: readonly { collection: string; prefix: string; edition?: string }[],
  /** The site's editions in order — the first is the main one. */
  editions: readonly string[],
  locales: string[],
  /** The routes the site's server answers — never claimed by an edition redirect. */
  reserved: readonly string[] = []
): Record<string, { redirect: { to: string; statusCode: 301 } }> {
  const byCollection = new Map(
    sources.map((source) => [source.collection, source])
  );

  return {
    ...editionRedirectRules(
      pages.map((page) => ({
        path: page.path,
        edition: byCollection.get(page.collection)?.edition
      })),
      editions,
      locales,
      reserved
    ),
    ...redirectRules(
      pages.map((page) => ({
        path: page.path,
        prefix: byCollection.get(page.collection)?.prefix ?? '',
        redirectFrom: Array.isArray(page.content.redirectFrom)
          ? (page.content.redirectFrom as string[])
          : []
      })),
      locales
    )
  };
}

/**
 * The routes a set of server directories serves, as Nitro writes them. Read off
 * the files rather than from Nitro, because Nitro scans them after
 * `nitro:config`, where the redirect rules are written — so the file-to-route
 * rule below is Nitro's own (`scanServerRoutes` in nitropack 2), line for
 * line: a route group `(name)/` vanishes, `[...]` becomes `**`, `[...rest]`
 * `**:rest`, `[param]` `:param`, then one method and one environment suffix
 * (`.get.prod`, `.prod`) come off the end and a trailing `index` goes.
 * Anything looser left `(system)/health.get.ts` and `status.get.prod.ts`
 * unreserved, and an edition redirect shadowed both (review of #203).
 *
 * Every environment counts: a `.dev` route is absent in production, but
 * reserving it costs at most one redirect a page could have had.
 */
export function serverRoutes(dirs: readonly string[]): string[] {
  const routes: string[] = [];

  const walk = (root: string, dir: string, base: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(root, path, base);
        continue;
      }
      // Nitro's own glob: `**/*.{js,mjs,cjs,ts,mts,cts,tsx,jsx}`.
      if (!/\.(?:[cm]?[jt]s|[jt]sx)$/.test(entry.name)) continue;

      routes.push(nitroRoute(relative(root, path).split(sep).join('/'), base));
    }
  };

  for (const dir of dirs) {
    for (const [folder, base] of [
      ['routes', '/'],
      ['api', '/api']
    ] as const) {
      const root = join(dir, folder);
      if (existsSync(root)) walk(root, root, base);
    }
  }

  return [...new Set(routes)];
}

const nitroSuffix =
  /(\.(?<method>connect|delete|get|head|options|patch|post|put|trace))?(\.(?<env>dev|prod|prerender))?$/;

/** One file's route, by Nitro's rule; `file` is relative, `/`-separated. */
export function nitroRoute(file: string, base: string): string {
  let route = file
    .replace(/\.[A-Za-z]+$/, '')
    .replace(/\(([^(/\\]+)\)[/\\]/g, '')
    .replace(/\[\.{3}]/g, '**')
    .replace(/\[\.{3}(\w+)]/g, '**:$1')
    .replace(/\[([^/\]]+)]/g, ':$1');
  route = `/${base.replace(/^\/+|\/+$/g, '')}/${route}`
    .replace(/\/{2,}/g, '/')
    .replace(/(.)\/$/, '$1');
  const suffix = route.match(nitroSuffix);
  if (suffix?.index) route = route.slice(0, suffix.index);
  return route.replace(/\/index$/, '') || '/';
}

/**
 * Every route the built site's server answers: the handlers modules register
 * (`/mcp` and its own routes come from `@nuxtjs/mcp-toolkit`) and the files in
 * every layer's `server/` directory.
 */
export function reservedRoutes(
  nuxt: Nuxt,
  handlers:
    | readonly ({ route?: string; middleware?: boolean } | undefined)[]
    | undefined = nuxt.options.serverHandlers
): string[] {
  return [
    // Middleware runs on every request and answers none of them by itself.
    ...(handlers ?? [])
      .filter((handler) => handler && !handler.middleware)
      .map((handler) => handler!.route)
      .filter(Boolean),
    ...serverRoutes(
      nuxt.options._layers.map(
        (layer) =>
          (layer.config as { serverDir?: string }).serverDir ??
          join(layer.config.rootDir, 'server')
      )
    )
  ] as string[];
}

/** Every locale that appears as a URL segment; the default one does not. */
export function localeSegments(nuxt: Nuxt): string[] {
  const i18n = (
    nuxt.options as {
      i18n?: {
        locales?: (string | { code: string })[];
        defaultLocale?: string;
        strategy?: string;
      };
    }
  ).i18n;

  if (!i18n?.locales?.length) return [];

  const codes = i18n.locales.map((locale) =>
    typeof locale === 'string' ? locale : locale.code
  );

  return i18n.strategy === 'prefix'
    ? codes
    : codes.filter((code) => code !== i18n.defaultLocale);
}

/**
 * The rules themselves, over data rather than over a build.
 *
 * A `redirectFrom` entry is written the way the page's own links are — relative
 * to its source, without the prefix the site happens to serve it under. So each
 * one becomes one rule per locale plus the unprefixed form, all pointing at the
 * page's real path.
 */
export function redirectRules(
  pages: { path: string; prefix: string; redirectFrom: string[] }[],
  locales: string[]
): Record<string, { redirect: { to: string; statusCode: 301 } }> {
  const rules: Record<string, { redirect: { to: string; statusCode: 301 } }> =
    {};

  for (const page of pages) {
    for (const from of page.redirectFrom) {
      if (!isLiteralPath(from)) continue;

      const source = isInsidePrefix(from, page.prefix)
        ? from
        : `${page.prefix}${from}`;

      // A page redirecting to itself is a loop, not a redirect.
      if (source === page.path) continue;

      for (const locale of ['', ...locales]) {
        const at = locale ? `/${locale}${source}` : source;
        const to = locale ? `/${locale}${page.path}` : page.path;

        rules[at] ??= { redirect: { to, statusCode: 301 } };
      }
    }
  }

  return rules;
}

/**
 * A former URL written out in full: one path, not a pattern.
 *
 * Route rules are matched by pattern, so `/**` or `/:slug` in a page's
 * frontmatter would be a rule over every URL it matches — the whole site, the
 * MCP endpoint and `llms.txt` included — written by whoever may edit a page.
 * A page owns the URLs it used to live at, so only a literal path is one: no
 * wildcard or parameter segment, no `.`/`..` segment, no empty segment, no
 * backslash.
 */
export function isLiteralPath(path: string): boolean {
  if (!path.startsWith('/') || path.includes('\\')) return false;

  return path
    .slice(1)
    .split('/')
    .every(
      (segment, index, all) =>
        (segment !== '' || index === all.length - 1) &&
        segment !== '.' &&
        segment !== '..' &&
        !segment.includes('*') &&
        !segment.startsWith(':')
    );
}

const isInsidePrefix = (path: string, prefix: string) =>
  Boolean(prefix) && (path === prefix || path.startsWith(`${prefix}/`));
