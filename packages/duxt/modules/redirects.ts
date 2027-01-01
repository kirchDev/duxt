import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Nuxt } from '@nuxt/schema';
import { readDuxtBuildConfig } from '../build/config/duxt-app-config';
import { servedLocaleCodes } from '../build/config/serve-locales';
import {
  duxtManifest,
  duxtSectionTypes
} from '../build/sections/sections-resolve';
import { resolveLatestRefs } from '../build/sources/sources-git';
import { readContentCache } from '../build/content/content-cache';
import { sectionRedirects } from '../build/content/section-redirects';
import {
  writeSectionRouting,
  type SectionRouting
} from '../build/content/section-routing';
import { isNavigationMeta } from '../build/content/navigation-meta';
import {
  servesChinese,
  type DuxtFallbackLocale
} from '../app/utils/locale-script';
import { duxtFallbackLocale } from '../build/config/fallback-locale';
import { splitLocalePath } from '../app/utils/locale-path';
import {
  editionRedirectRules,
  recordEditions,
  resolveEditions,
  routeMatches
} from '../build/sources/editions';
import { staticPathKey } from './runtime/content-bundles/static-path';
import {
  retiredSections,
  type DuxtRetiredSection
} from '../build/sections/sections-retired';
import { versionAliases } from '../build/sources/version-aliases';
import type { DuxtVersionAlias } from '../build/sources/version-alias-redirect';
import {
  healthPageConflicts,
  healthRoutes,
  validateHealthRoutes,
  registerHealthRoutes
} from '../build/config/health';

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
export interface DuxtRedirectTables extends SectionRouting {
  health: string[];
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
  /**
   * The per-version prefixes a version-neutral section used to have, and the
   * locale segments a request may carry — read by
   * `server/middleware/retired-sections.ts` (#220).
   */
  /**
   * The changelog's retired per-version prefixes (#220), and the routes a
   * live handler answers, which those redirects never take.
   */
  retiredSections: {
    sections: DuxtRetiredSection[];
    locales: string[];
    reserved: string[];
  };
  /**
   * The releases a line took in, by their former prefix — read by
   * `server/middleware/version-aliases.ts`.
   */
  versionAliases: { aliases: DuxtVersionAlias[]; locales: string[] };
}

export function duxtRedirectTables(nuxt: Nuxt): DuxtRedirectTables {
  const holder = nuxt as Nuxt & { _duxtRedirectTables?: DuxtRedirectTables };
  return (holder._duxtRedirectTables ??= {
    health: [],
    redirects: [],
    imageRedirects: {},
    redirectOverrides: [],
    prerendered: [],
    sectionTargets: {},
    sectionLocales: [],
    retiredSections: { sections: [], locales: [], reserved: [] },
    versionAliases: { aliases: [], locales: [] }
  });
}

export default function duxtRedirects(_options: unknown, nuxt: Nuxt) {
  const tables = duxtRedirectTables(nuxt);

  nuxt.options.build.templates.push({
    filename: 'types/duxt-redirects.d.ts',
    write: true,
    getContents: () =>
      `declare module '#duxt/redirects' { const tables: { health: string[]; redirects: string[]; imageRedirects: Record<string, { redirect: { to: string; statusCode: 301 } }>; redirectOverrides: string[]; prerendered: string[]; sectionTargets: Record<string, string>; retiredSections?: { sections: { from: string; to: string; pages: string[]; kept: string[] }[]; locales: string[]; reserved: string[] }; versionAliases?: { aliases: { from: string; to: string }[]; locales: string[] } }; export default tables; }\n` +
      `declare module '#build/duxt-section-targets.mjs' { const targets: Record<string, string>; export default targets; }\n`
  });
  nuxt.options.build.templates.push({
    filename: 'duxt-section-targets.mjs',
    getContents: () =>
      `export default ${JSON.stringify(tables.sectionTargets)};\n`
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
  const health = healthRoutes(config?.health, isLiteralPath);
  let healthOwners: DuxtServerHandler[] = [];
  let healthPages: ReturnType<typeof healthPageConflicts> = new Map();
  let healthRedirects: Record<string, unknown> = {};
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
  const generatedSectionRules: DuxtRedirectTables['imageRedirects'] = {};
  const frontmatterRules = () =>
    configured
      ? pageRedirectRuleSets(
          configured.pages,
          sources,
          editions,
          localeSegments(nuxt)
        ).frontmatter
      : {};

  const publishSections = () => {
    if (configured) writeSectionRouting(nuxt.options.rootDir, tables);
  };
  nuxt.hook('build:done', publishSections);

  // Outside the hook below, because Nitro keeps this until the build ends. A
  // function made in the hook would keep the hook's variables too, and with
  // them every parsed page: 765 MB of heap on duxt.app.
  const redirectsModule = () => `export default ${JSON.stringify(tables)};`;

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
      '#duxt/redirects': redirectsModule
    };

    const cached = readContentCache(
      nuxt,
      sources.map((source) => source.collection),
      true,
      { shared: true }
    );
    const pages = cached?.filter((page) => !isNavigationMeta(page.path));

    const resolved = await resolvedNitro(nuxt, nitro);
    const handlerEnv = nitroEnvs(
      resolved.options.dev ?? nuxt.options.dev,
      resolved.options.preset
    );
    const handlers = await siteServerHandlers(nuxt, resolved);
    const reserved = servedRoutes(handlers, handlerEnv);
    tables.health = [...health.keys()];
    healthOwners = handlers.filter(
      (handler) =>
        handler.route &&
        health.has(staticPathKey(handler.route)) &&
        servedRoutes([handler], handlerEnv).length
    );
    reserved.push(...tables.health.filter((path) => !reserved.includes(path)));
    const locales = localeSegments(nuxt);
    healthPages = healthPageConflicts(health, pages ?? [], locales);
    (nuxt as Nuxt & { _duxtReservedRoutes?: string[] })._duxtReservedRoutes =
      reserved;

    // The changelog's old per-version URLs (#220), before the early return:
    // a site with no frontmatter redirects still has them.
    tables.retiredSections = {
      sections: retiredSections(sources, pages ?? []),
      locales,
      reserved
    };
    // A line's former releases (`releases.select`), likewise unconditional.
    tables.versionAliases = {
      aliases: versionAliases(declared, sources),
      locales
    };

    if (!cached || !pages?.length) return;
    const i18n = nuxt.options.i18n as
      | {
          strategy?: string;
          defaultLocale?: string;
          fallbackLocale?: DuxtFallbackLocale;
        }
      | undefined;
    const sectionLocales =
      i18n?.strategy === 'no_prefix'
        ? []
        : servedLocaleCodes(nuxt).filter(
            (code) =>
              code !== i18n?.defaultLocale ||
              i18n?.strategy === 'prefix' ||
              i18n?.strategy === 'prefix_and_default'
          );
    tables.sectionLocales = sectionLocales;
    tables.sectionDefaultLocale = i18n?.defaultLocale;
    const sets = pageRedirectRuleSets(
      pages,
      sources,
      editions,
      locales,
      reserved
    );
    healthRedirects = Object.fromEntries(
      Object.entries(sets.frontmatter).filter(([path]) =>
        health.has(staticPathKey(path))
      )
    );
    const rules = { ...sets.edition, ...sets.frontmatter };

    // What the page falls back to, where the build has read it.
    const fallbackLocale =
      duxtFallbackLocale(nuxt) === undefined
        ? i18n?.fallbackLocale
        : duxtFallbackLocale(nuxt);
    const redirectsFor = (reader: string | undefined) =>
      sectionRedirects(
        cached,
        sources,
        editions,
        sectionLocales,
        reader,
        fallbackLocale
      );
    const sections = redirectsFor(i18n?.defaultLocale);
    // Without a prefix one address serves every reader, so it redirects only
    // where it would for each of them.
    const readers = servedLocaleCodes(nuxt);
    if (i18n?.strategy === 'no_prefix' && servesChinese(readers))
      for (const reader of readers) {
        const own = redirectsFor(reader);
        for (const [path, to] of Object.entries(sections))
          if (own[path] !== to) delete sections[path];
      }

    for (const [path, to] of Object.entries(sections)) {
      if (reserved.some((route) => routeMatches(route, path))) continue;
      const rule = nitro.routeRules?.[path];
      if (sets.frontmatter[path]) {
        if (!rule)
          tables.sectionTargets[path] = sets.frontmatter[path].redirect.to;
        continue;
      }
      if (!answersNothing(rule)) continue;
      const destination =
        i18n?.strategy === 'prefix' &&
        i18n.defaultLocale &&
        !splitLocalePath(path, sectionLocales).locale
          ? `/${i18n.defaultLocale}${to}`
          : to;
      tables.sectionTargets[path] = destination;
      const generated = {
        redirect: { to: destination, statusCode: 301 as const }
      };
      generatedSectionRules[path] = generated;
      (nitro.routeRules ??= {})[path] = { ...rule, ...generated };
    }
    // Kept until the prerender ends, so only what the rules read: the parsed
    // pages themselves came to about 600 MB of heap on duxt.app, held through
    // the server bundle that follows the prerender.
    configured = { pages: redirectSourcePages(pages), reserved };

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
    // Late and prerender-written routes count for the retired changelog
    // prefixes too, whether or not the site has a page redirect.
    tables.retiredSections.reserved = reserved;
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
    const claimedSections = Object.fromEntries(
      Object.entries(generatedSectionRules).filter(([path]) =>
        reserved.some((route) => routeMatches(route, path))
      )
    );
    withdrawRedirects(holders, claimedSections);
    for (const path of Object.keys(claimedSections)) {
      delete generatedSectionRules[path];
      delete tables.sectionTargets[path];
    }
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

  // Nuxt gives every redirect route rule a page of its own, a stub, and the
  // server builds a router with all of them for every request it renders.
  // `pages:resolved` runs after Nuxt's own `pages:extend`, which adds them.
  nuxt.hook('pages:resolved', (pages) => {
    const kept = withoutRedirectStubs(
      pages,
      new Set([...tables.redirects, ...Object.keys(tables.sectionTargets)])
    );
    if (kept.length !== pages.length) pages.splice(0, pages.length, ...kept);
  });

  // A Nitro module registers its handlers while Nitro is created, after
  // `nitro:config` (review of #203, round 6), so its routes are reserved here.
  nuxt.hook('nitro:init', (nitro) => {
    if (health.size) {
      const handlerEnv = nitroEnvs(nitro.options.dev, nitro.options.preset);
      const ownHealth = registerHealthRoutes(nitro, health, [
        ...healthOwners,
        ...nitro.options.handlers.filter(
          (handler) => servedRoutes([handler], handlerEnv).length
        )
      ]);
      if (ownHealth.length) {
        validateHealthRoutes(nitro, ownHealth, healthPages, healthRedirects);
      }
    }
    // On a file host a 301 becomes Nitro's tiny refresh document. On a
    // server, writing that document would mask the HTTP redirect at the edge.
    if (nitro.options.static) {
      nitro.hooks.hook('prerender:routes', (routes) => {
        // The crawler cannot discover old URLs once links point to the new
        // page. Seed the frontmatter redirects still owned by the layer and
        // let Nitro apply the site's prerender rules and ignore list.
        const frontmatter = frontmatterRules();
        for (const from of tables.redirects) {
          if (
            !isLiteralPath(from) ||
            tables.health.includes(staticPathKey(from))
          )
            continue;
          const target = frontmatter[from]?.redirect.to;
          if (target && nitro.options.routeRules[from]?.redirect?.to === target)
            routes.add(from);
        }
        for (const [from, to] of Object.entries(tables.sectionTargets)) {
          routes.add(from);
          routes.add(to);
        }
      });
    }
    nitro.hooks.hook('prerender:generate', (route) => {
      const target = tables.sectionTargets[staticPathKey(route.route)];
      if (!target) return;
      if (!nitro.options.static) {
        route.skip = true;
        return;
      }
      if (!route.contents?.includes('<meta http-equiv="refresh"')) return;
      const destination = JSON.stringify(target).replaceAll('<', '\\u003c');
      route.contents = route.contents.replace(
        '<head>',
        `<head><script>location.replace(${destination}+location.search+location.hash)</script>`
      );
    });
    const options = nitro.options as unknown as Options;
    const dev = options.dev ?? nuxt.options.dev;
    const known = recordedReservedRoutes(nuxt as Nuxt) ?? [];
    const late = servedRoutes(
      options.handlers ?? [],
      nitroEnvs(dev, options.preset)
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
        // Once, not per redirect: it reads every page, and a site with many
        // versions has thousands of both.
        const frontmatter = frontmatterRules();
        const editionOwned = tables.redirects.filter(
          (path) =>
            !(path in frontmatter) &&
            patterns.some((pattern) => routeMatches(pattern, path))
        );
        const held = Object.fromEntries(
          Object.entries(generatedSectionRules).filter(([path]) =>
            patterns.some((pattern) => routeMatches(pattern, path))
          )
        );
        for (const path of editionOwned)
          held[path] = tables.imageRedirects[path]!;
        if (!Object.keys(held).length) return;
        config.routeRules = { ...config.routeRules };
        withdrawRedirects([config.routeRules], held);
      }
    );
    nitro.hooks.hook(
      'prerender:done',
      ({ prerenderedRoutes }: { prerenderedRoutes: { route: string }[] }) => {
        // Nitro's static server answers a written file at each spelling of
        // its path, with or without the trailing slash, so both are
        // reserved (round 10).
        const written = [
          ...new Set(
            prerenderedRoutes.flatMap((route) => [
              route.route,
              staticPathKey(route.route)
            ])
          )
        ];
        const envs = nitroEnvs(false, options.preset);
        tables.prerendered = [
          ...new Set(
            servedRoutes(prerenderOnly(), envs, written).map(staticPathKey)
          )
        ];
        reconcile(options, [
          ...tables.health,
          ...servedRoutes(handlers(), envs, written)
        ]);
        publishSections();
      }
    );
  });
}

/** Of each page, only what `pageRedirectRuleSets` reads. */
export function redirectSourcePages(
  pages: Parameters<typeof pageRedirectRuleSets>[0]
): Parameters<typeof pageRedirectRuleSets>[0] {
  return pages.map(({ path, collection, content }) => ({
    path,
    collection,
    content:
      content.redirectFrom === undefined
        ? {}
        : { redirectFrom: content.redirectFrom }
  }));
}

/** The component Nuxt gives the page it adds for a redirect route rule. */
const REDIRECT_STUB =
  /[\\/]pages[\\/]runtime[\\/]component-stub(\.[cm]?[jt]s)?$/;

/**
 * The pages without the stubs Nuxt adds for the layer's own redirects.
 *
 * Nuxt adds a page for every route rule that redirects, so that the router
 * matches its path. The server builds that router for each page it renders,
 * and every `localePath()` walks its routes in order: duxt.app has about ten
 * thousand redirects, one for each moved page in each edition and locale, and
 * the deploy prerender took hours instead of half an hour. The layer's
 * catch-all page already matches these paths, and Nuxt's `route-rules`
 * middleware redirects in the browser whichever page matched. A stub for a
 * rule the layer did not write is kept.
 */
export function withoutRedirectStubs<
  Page extends { path: string; file?: string }
>(pages: Page[], owned: ReadonlySet<string>): Page[] {
  if (!owned.size) return pages;
  return pages.filter(
    (page) =>
      !(page.file && REDIRECT_STUB.test(page.file) && owned.has(page.path))
  );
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
    static?: boolean;
    scanDirs: string[];
    ignore?: string[];
    apiDir?: string;
    apiBaseURL?: string;
    routesDir?: string;
    handlers?: readonly DuxtServerHandler[];
    routeRules?: Record<string, { prerender?: boolean } | undefined>;
  };
  logger?: unknown;
}

/** A handler as Nitro and Nuxt declare it: `env` is one condition or several. */
export interface DuxtServerHandler {
  route?: string;
  handler?: string;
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
  return servedRoutes(
    await siteServerHandlers(nuxt, nitro, scanner),
    // Nothing prerendered is reserved here: only what the prerender writes.
    nitroEnvs(nitro.options.dev ?? nuxt.options.dev, nitro.options.preset)
  );
}

async function siteServerHandlers(
  nuxt: Pick<Nuxt, 'options'>,
  nitro: DuxtNitro,
  scanner?: NitroScanner
): Promise<DuxtServerHandler[]> {
  const { scanServerRoutes } = scanner ?? (await importNitropack(nuxt));
  const scan = (dir: string, prefix?: string) =>
    scanServerRoutes(nitro as never, dir, prefix);
  const scanned = await Promise.all([
    scan(nitro.options.apiDir || 'api', nitro.options.apiBaseURL || '/api'),
    scan(nitro.options.routesDir || 'routes')
  ]);
  return [
    ...scanned.flat(),
    ...(nitro.options.handlers ?? []),
    ...((nuxt.options.serverHandlers ?? []) as DuxtServerHandler[])
  ];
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
