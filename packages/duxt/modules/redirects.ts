import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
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
  resolveEditions,
  routeMatches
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
  /**
   * The paths a prerender-only handler wrote in the build that shipped: the
   * server answers them with a static file, so a content bundle's redirect,
   * computed without a prerender, never takes them (review of #203, round 9).
   */
  prerendered: string[];
}

export function duxtRedirectTables(nuxt: Nuxt): DuxtRedirectTables {
  const holder = nuxt as Nuxt & { _duxtRedirectTables?: DuxtRedirectTables };
  return (holder._duxtRedirectTables ??= {
    redirects: [],
    imageRedirects: {},
    redirectOverrides: [],
    prerendered: []
  });
}

export default function duxtRedirects(_options: unknown, nuxt: Nuxt) {
  const tables = duxtRedirectTables(nuxt);

  nuxt.options.build.templates.push({
    filename: 'types/duxt-redirects.d.ts',
    write: true,
    getContents: () =>
      `declare module '#duxt/redirects' { const tables: { redirects: string[]; imageRedirects: Record<string, { redirect: { to: string; statusCode: 301 } }>; redirectOverrides: string[]; prerendered: string[] }; export default tables; }\n`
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

  // What `nitro:config` decided, for `nitro:init` to revisit.
  let configured:
    | { pages: Parameters<typeof pageRedirectRules>[0]; reserved: string[] }
    | undefined;
  const frontmatterRules = () =>
    configured
      ? pageRedirectRuleSets(
          configured.pages,
          sources,
          editions,
          localeSegments(nuxt)
        ).frontmatter
      : {};

  // `nitro:config` rather than `build:done`: route rules are read when Nitro is
  // configured — the prerenderer is created from this very config — and
  // Content has filled the cache by then (it parses in its own `modules:done`
  // listener, which runs earlier).
  nuxt.hook('nitro:config', async (nitro) => {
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

    const reserved = await reservedRoutes(
      nuxt,
      await resolvedNitro(nuxt, nitro)
    );
    (nuxt as Nuxt & { _duxtReservedRoutes?: string[] })._duxtReservedRoutes =
      reserved;

    if (!pages?.length) return;
    configured = { pages, reserved };

    const sets = pageRedirectRuleSets(
      pages,
      sources,
      editions,
      localeSegments(nuxt),
      reserved
    );
    const rules = { ...sets.edition, ...sets.frontmatter };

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
    // An EDITION redirect joins a rule that neither redirects nor proxies —
    // `prerender: false`, headers, cache — rather than being dropped for it
    // (review of #203, round 8: `/disabled`). A `redirectFrom` keeps the
    // precedence it always had: any rule on its path wins (round 9).
    const owned = Object.keys(rules).filter((path) =>
      joins(path in sets.edition, nitro.routeRules?.[path])
    );

    nitro.routeRules = { ...rules, ...nitro.routeRules };
    for (const path of owned)
      if (nitro.routeRules[path] !== rules[path])
        nitro.routeRules[path] = {
          ...nitro.routeRules[path],
          redirect: rules[path]!.redirect
        };
    tables.redirects = owned;
    tables.imageRedirects = Object.fromEntries(
      owned.map((path) => [path, rules[path]!])
    );
  });

  type Options = DuxtNitro['options'] & {
    routeRules?: Record<string, unknown>;
    runtimeConfig?: { nitro?: { routeRules?: Record<string, unknown> } };
    _config?: { routeRules?: Record<string, unknown> };
  };

  // Bring the shipped redirects in line with `reserved`, in everything that
  // holds them: the route rules, their runtime copy, the config the
  // prerenderer is created from, and the tables the server reads. A redirect
  // a newly reserved path no longer takes is withdrawn — only the redirect: a
  // module may have put headers or cache settings on the same rule, and those
  // are its own (round 7). One a path no longer reserved takes again is
  // restored, unless another rule there already answers.
  const reconcile = (options: Options, reserved: string[]) => {
    (nuxt as Nuxt & { _duxtReservedRoutes?: string[] })._duxtReservedRoutes =
      reserved;
    if (!configured) return;

    const sets = pageRedirectRuleSets(
      configured.pages,
      sources,
      editions,
      localeSegments(nuxt),
      reserved
    );
    const rules = { ...sets.edition, ...sets.frontmatter };
    const holders = [
      options.routeRules,
      options.runtimeConfig?.nitro?.routeRules,
      options._config?.routeRules
    ];
    const dropped = tables.redirects.filter((path) => !(path in rules));
    withdrawRedirects(
      holders,
      Object.fromEntries(
        dropped.map((path) => [path, tables.imageRedirects[path]!])
      )
    );
    const restored = Object.keys(rules).filter(
      (path) =>
        !tables.redirects.includes(path) &&
        joins(path in sets.edition, options.routeRules?.[path])
    );
    for (const holder of new Set(holders)) {
      if (!holder) continue;
      for (const path of restored)
        holder[path] = {
          ...(holder[path] as object | undefined),
          redirect: rules[path]!.redirect
        };
    }

    tables.redirects = [
      ...tables.redirects.filter((path) => !dropped.includes(path)),
      ...restored
    ];
    for (const path of dropped) delete tables.imageRedirects[path];
    for (const path of restored) tables.imageRedirects[path] = rules[path]!;
  };

  // A Nitro module registers its handlers while Nitro is created, after
  // `nitro:config` (review of #203, round 6), so its routes are reserved here.
  nuxt.hook('nitro:init', (nitro) => {
    const options = nitro.options as unknown as Options;
    const dev = options.dev ?? nuxt.options.dev;
    const known = recordedReservedRoutes(nuxt as Nuxt) ?? [];
    const late = servedRoutes(
      options.handlers ?? [],
      nitroEnvs(dev, options.preset),
      dev ? [] : prerenderedPaths(options)
    ).filter((route) => !known.includes(route));
    if (late.length) reconcile(options, [...known, ...late]);

    // What the prerenderer writes is known only once it has run: a
    // `prerender:routes` hook may add a path, the crawler discovers more, and
    // Nitro still skips what `prerender.ignore` or a `prerender: false` rule
    // excludes (review of #203, rounds 8 and 9). So the prerenderer is
    // created without an edition redirect on any path a prerender-only
    // handler could write — whatever it reaches renders the handler — and the
    // shipped server, which Nuxt builds after the prerender, is reconciled
    // with the paths actually written.
    const handlers = () => [
      ...((nitro as { scannedHandlers?: DuxtServerHandler[] })
        .scannedHandlers ?? []),
      ...(options.handlers ?? [])
    ];
    const prerenderOnly = () =>
      handlers().filter(
        (handler) =>
          handler.route &&
          !handler.middleware &&
          servedRoutes([handler], nitroEnvs(false, options.preset)).length ===
            0 &&
          servedRoutes([handler], new Set(['prerender'])).length > 0
      );
    nitro.hooks.hook(
      'prerender:config',
      (config: { routeRules?: Record<string, unknown> }) => {
        const patterns = prerenderOnly().map((handler) => handler.route!);
        const editionOwned = tables.redirects.filter(
          (path) =>
            !(configured && path in frontmatterRules()) &&
            patterns.some((pattern) => routeMatches(pattern, path))
        );
        if (!editionOwned.length) return;
        config.routeRules = { ...config.routeRules };
        withdrawRedirects(
          [config.routeRules],
          Object.fromEntries(
            editionOwned.map((path) => [path, tables.imageRedirects[path]!])
          )
        );
      }
    );
    nitro.hooks.hook(
      'prerender:done',
      ({ prerenderedRoutes }: { prerenderedRoutes: { route: string }[] }) => {
        const written = prerenderedRoutes.map((route) => route.route);
        const envs = nitroEnvs(false, options.preset);
        tables.prerendered = servedRoutes(prerenderOnly(), envs, written);
        reconcile(options, servedRoutes(handlers(), envs, written));
      }
    );
  });
}

/**
 * Whether a layer redirect takes a path a route rule already names: none
 * there always; an edition redirect also where that rule neither redirects
 * nor proxies; a `redirectFrom` never.
 */
function joins(edition: boolean, rule: unknown): boolean {
  return !rule || (edition && answersNothing(rule));
}

/** A route rule that sends no request elsewhere: none, or neither redirect nor proxy. */
export function answersNothing(rule: unknown): boolean {
  if (!rule || typeof rule !== 'object') return true;
  const { redirect, proxy } = rule as { redirect?: unknown; proxy?: unknown };
  return !redirect && !proxy;
}

/**
 * Take the layer's redirect off each path of `owned`, in every holder of the
 * route rules, keeping whatever else the rule carries — a module's headers,
 * cache or CORS settings on the same path (review of #203, round 7). Only a
 * redirect still pointing where the layer sent it is the layer's; a rule left
 * with nothing is removed, as if the layer had never written it.
 */
export function withdrawRedirects(
  holders: readonly (Record<string, unknown> | undefined)[],
  owned: Record<string, { redirect?: { to?: string } | string }>
): void {
  const target = (redirect: unknown) =>
    typeof redirect === 'string'
      ? redirect
      : (redirect as { to?: string } | undefined)?.to;
  for (const holder of new Set(holders)) {
    if (!holder) continue;
    for (const [path, ours] of Object.entries(owned)) {
      const rule = holder[path];
      if (!rule || typeof rule !== 'object') continue;
      const { redirect, ...rest } = rule as Record<string, unknown>;
      if (target(redirect) !== target(ours.redirect)) continue;
      if (Object.keys(rest).length) holder[path] = rest;
      else delete holder[path];
    }
  }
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
  ...args: Parameters<typeof pageRedirectRuleSets>
): Record<string, { redirect: { to: string; statusCode: 301 } }> {
  const { edition, frontmatter } = pageRedirectRuleSets(...args);
  return { ...edition, ...frontmatter };
}

/**
 * `pageRedirectRules` by origin: the automatic edition redirects, and the
 * `redirectFrom` ones a page's author wrote, which win on the same path. The
 * two meet a site's own route rules differently (review of #203, round 9).
 */
export function pageRedirectRuleSets(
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
): Record<
  'edition' | 'frontmatter',
  Record<string, { redirect: { to: string; statusCode: 301 } }>
> {
  const byCollection = new Map(
    sources.map((source) => [source.collection, source])
  );
  const frontmatter = redirectRules(
    pages.map((page) => ({
      path: page.path,
      prefix: byCollection.get(page.collection)?.prefix ?? '',
      redirectFrom: Array.isArray(page.content.redirectFrom)
        ? (page.content.redirectFrom as string[])
        : []
    })),
    locales
  );
  const edition = Object.fromEntries(
    Object.entries(
      editionRedirectRules(
        pages.map((page) => ({
          path: page.path,
          edition: byCollection.get(page.collection)?.edition
        })),
        editions,
        locales,
        reserved
      )
    ).filter(([path]) => !(path in frontmatter))
  );
  return { edition, frontmatter };
}

/**
 * The slice of the Nitro instance the reservation reads: its resolved options.
 * Structural, so the layer needs no `nitropack` types of its own.
 */
export interface DuxtNitro {
  options: {
    dev?: boolean;
    preset?: string;
    scanDirs: string[];
    ignore?: string[];
    apiDir?: string;
    apiBaseURL?: string;
    routesDir?: string;
    handlers?: readonly DuxtServerHandler[];
    prerender?: {
      routes?: readonly string[];
      ignore?: readonly PrerenderIgnore[];
    };
    routeRules?: Record<string, { prerender?: boolean } | undefined>;
  };
  logger?: unknown;
}

/** A handler as Nitro and Nuxt declare it: `env` is one condition or several. */
export interface DuxtServerHandler {
  route?: string;
  middleware?: boolean;
  env?: string | readonly string[];
}

/** What the reservation calls of Nitro: its option resolution and route scan. */
export interface NitroScanner {
  loadOptions(config: object): Promise<DuxtNitro['options']>;
  scanServerRoutes(
    nitro: never,
    dir: string,
    prefix?: string
  ): Promise<DuxtServerHandler[]>;
}

/**
 * The `nitropack` this site's Nuxt builds with: resolved from Nuxt's own
 * server builder (`@nuxt/nitro-server`), falling back to Nuxt itself, which
 * carried Nitro before the builder was split out. Never the layer's own copy —
 * it has none, and another version could scan by other rules.
 */
export async function importNitropack(
  nuxt: Pick<Nuxt, 'options'>
): Promise<NitroScanner> {
  const { importModule, tryResolveModule } = await import('nuxt/kit');
  const nuxtEntry = await tryResolveModule('nuxt', [
    nuxt.options.rootDir,
    ...(nuxt.options.modulesDir ?? []),
    fileURLToPath(import.meta.url)
  ]);
  const builder = nuxtEntry
    ? await tryResolveModule('@nuxt/nitro-server', pathToFileURL(nuxtEntry))
    : undefined;
  return importModule<NitroScanner>('nitropack', {
    url: [builder, nuxtEntry]
      .filter((entry): entry is string => Boolean(entry))
      .map((entry) => pathToFileURL(entry))
  });
}

/**
 * The Nitro options `config` resolves to — by Nitro's own `loadOptions`, the
 * call `createNitro` makes with this same config right after `nitro:config`.
 * The hook is the last moment a route rule can join the config (the
 * prerenderer is built from it), and the only one before Nitro exists, so the
 * resolution is run here rather than reimplemented: scan directories against
 * Nitro's `srcDir`, `ignore`, the preset (review of #203, round 5).
 */
export async function resolvedNitro(
  nuxt: Pick<Nuxt, 'options'>,
  config: object,
  scanner?: NitroScanner
): Promise<DuxtNitro> {
  const nitropack = scanner ?? (await importNitropack(nuxt));
  return {
    options: await nitropack.loadOptions({ ...config }),
    logger: console
  };
}

/**
 * The environments Nitro bundles a suffixed handler for in the server it
 * ships, mirroring its own condition set: `dev` or `prod` and the preset's
 * name. `prerender` is not among them: a prerender-only handler answers in
 * production only through the static file the prerenderer writes, and only
 * for a route it was scheduled to render (`prerenderedBy`).
 */
export function nitroEnvs(dev: boolean, preset?: string): Set<string> {
  return new Set(
    [dev ? 'dev' : 'prod', preset].filter((env): env is string => Boolean(env))
  );
}

/** A `prerender.ignore` entry, as Nitro takes it. */
export type PrerenderIgnore = string | RegExp | ((path: string) => boolean);

/**
 * The concrete paths the prerenderer is scheduled to write, as Nitro seeds
 * them: `prerender.routes`, and every route rule with `prerender` whose path
 * has no `*`. A wildcard rule only marks what a crawl happens to reach — it
 * enqueues nothing — and a `.prerender` handler answers in production only
 * through the files written here (review of #203, rounds 6 and 7). Filtered
 * as Nitro filters them (`prerenderSelection`); what a `prerender:routes`
 * hook adds is only known once the prerenderer runs, and settled there.
 */
export function prerenderedPaths(options: {
  prerender?: {
    routes?: readonly string[];
    ignore?: readonly PrerenderIgnore[];
  };
  routeRules?: Record<string, { prerender?: boolean } | undefined>;
}): string[] {
  return prerenderSelection(
    [
      ...(options.prerender?.routes ?? []),
      ...Object.entries(options.routeRules ?? {})
        .filter(([path, rule]) => rule?.prerender && !path.includes('*'))
        .map(([path]) => path)
    ],
    options
  );
}

/**
 * The scheduled paths Nitro actually renders, by its own `canPrerender`:
 * none that a `prerender.ignore` entry matches (a string by prefix, a RegExp,
 * a function), and none whose route rules end at `prerender: false` — the
 * most specific rule that sets it decides (review of #203, round 8).
 */
export function prerenderSelection(
  scheduled: Iterable<string>,
  options: {
    prerender?: { ignore?: readonly PrerenderIgnore[] };
    routeRules?: Record<string, { prerender?: boolean } | undefined>;
  }
): string[] {
  const ignored = (path: string) =>
    (options.prerender?.ignore ?? []).some((pattern) =>
      typeof pattern === 'string'
        ? path.startsWith(pattern)
        : typeof pattern === 'function'
          ? pattern(path) === true
          : pattern instanceof RegExp && pattern.test(path)
    );
  const disabled = (path: string) => {
    const deciding = Object.entries(options.routeRules ?? {})
      .filter(
        ([pattern, rule]) =>
          typeof rule?.prerender === 'boolean' && routeMatches(pattern, path)
      )
      .sort(([a], [b]) => specificity(b, path) - specificity(a, path))[0];
    return deciding?.[1]?.prerender === false;
  };
  return [...new Set(scheduled)].filter(
    (path) => !ignored(path) && !disabled(path)
  );
}

/** How closely a rule pattern names `path`: the exact path, then the longest. */
const specificity = (pattern: string, path: string) =>
  pattern === path ? Number.MAX_SAFE_INTEGER : pattern.length;

/**
 * The routes a list of handlers answers in `envs`, by Nitro's own filter: a
 * handler with no environment always counts, one with several counts where
 * any of them holds (review of #203, round 5). A handler bundled only for
 * `prerender` answers nothing itself: what it reserves is each `prerendered`
 * path it matches — the files it writes — never its whole pattern, so
 * `/catalog/two` keeps its redirect when only `/catalog/one` was written
 * (round 7). Middleware runs on every request and answers none of them by
 * itself.
 */
export function servedRoutes(
  handlers: readonly (DuxtServerHandler | undefined)[],
  envs: ReadonlySet<string>,
  prerendered: readonly string[] = []
): string[] {
  const routes = handlers.flatMap((handler) => {
    if (!handler?.route || handler.middleware) return [];
    const conditions = (
      Array.isArray(handler.env) ? handler.env : [handler.env]
    ).filter(Boolean) as string[];
    if (conditions.length === 0 || conditions.some((env) => envs.has(env)))
      return [handler.route];
    return conditions.includes('prerender')
      ? prerendered.filter((path) => routeMatches(handler.route!, path))
      : [];
  });
  return [...new Set(routes)];
}

/**
 * Every route the built site's server answers: the handlers modules and the
 * Nitro config register (`/mcp` and its own routes come from
 * `@nuxtjs/mcp-toolkit`) and the files Nitro scans.
 *
 * THE SCAN IS NITRO'S OWN. `scanServerRoutes` from the `nitropack` the site
 * builds with, over the options Nitro resolves (`resolvedNitro`), so they
 * decide: scan directories resolved against Nitro's `srcDir`, every
 * layer's `server/`, `apiDir` under `apiBaseURL`, `routesDir`, and
 * `nitro.ignore`. Every hand-written copy of that scan fell short of one of
 * them — route groups, environment suffixes, added scan directories, a custom
 * API base, a relative scan directory, an ignored file — and an edition
 * redirect shadowed a live handler, or a reserved dead one suppressed a
 * redirect, each time (review of #203, rounds 2 to 5).
 */
export async function reservedRoutes(
  nuxt: Pick<Nuxt, 'options'>,
  nitro: DuxtNitro,
  scanner?: NitroScanner
): Promise<string[]> {
  const { scanServerRoutes } = scanner ?? (await importNitropack(nuxt));
  const scan = (dir: string, prefix?: string) =>
    scanServerRoutes(nitro as never, dir, prefix);
  const scanned = await Promise.all([
    scan(nitro.options.apiDir || 'api', nitro.options.apiBaseURL || '/api'),
    scan(nitro.options.routesDir || 'routes')
  ]);
  return servedRoutes(
    [
      ...scanned.flat(),
      ...(nitro.options.handlers ?? []),
      ...((nuxt.options.serverHandlers ?? []) as DuxtServerHandler[])
    ],
    nitroEnvs(nitro.options.dev ?? nuxt.options.dev, nitro.options.preset),
    // Development prerenders nothing and bundles no `.prerender` handler.
    (nitro.options.dev ?? nuxt.options.dev)
      ? []
      : prerenderedPaths(nitro.options)
  );
}

/**
 * The reserved routes `nitro:config` recorded for this Nuxt instance, for
 * `duxt content pack`, which builds the site without bundling a server.
 * Undefined until Nitro has been configured.
 */
export function recordedReservedRoutes(nuxt: Nuxt): string[] | undefined {
  return (nuxt as Nuxt & { _duxtReservedRoutes?: string[] })
    ._duxtReservedRoutes;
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
