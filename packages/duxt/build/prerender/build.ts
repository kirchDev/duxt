import {
  constants,
  copyFileSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import type { Nuxt, NuxtHooks } from '@nuxt/schema';
import {
  duxtMarkdownPath,
  duxtReaderPath,
  splitLocalePath
} from '../../app/utils/locale-path';
import { sameLanguage, servesChinese } from '../../app/utils/locale-script';
import { duxtRedirectTables, resolvedNitro } from '../../modules/redirects';
import { planningBuild } from '../../modules/search-records';
import {
  readDuxtBuildConfig,
  type DuxtBuildConfig
} from '../config/duxt-app-config';
import { duxtFallbackLocale } from '../config/fallback-locale';
import { servedLocaleCodes } from '../config/serve-locales';
import {
  readContentCache,
  separateParseCache,
  shareContentCache,
  snapshotParseCache
} from '../content/content-cache';
import { splitDiagrams, type SplitDiagrams } from '../mermaid/setup';
import { routeMatches } from '../sources/editions';
import {
  routePrefix,
  sourcesForRoute,
  type DuxtResolvedSource
} from '../sources/sources-resolve';
import type { DuxtPrerenderCommand } from '../cli/cli';
import { captureDiagrams, restoreDiagrams } from './diagrams';
import {
  captureClient,
  resolvedContent,
  restoreClient,
  splitBuildId,
  type PageInputPolicy,
  type PageInputs
} from './inputs';
import { readRegularFile, readShared } from './files';
import {
  cacheSource,
  generatedAsset,
  pageInputPolicy,
  readAnalysisLines,
  readPageAnalysis,
  samplePageCache,
  takeCachedPages,
  verifyCachedSamples,
  writePageAnalysis,
  writePageCacheReceipt,
  type PageAnalysis
} from './page-cache';
import { writeSourceSnapshotTags } from './source-snapshot';
import {
  awaitShardSet,
  hashBytes,
  partFileName,
  pathOrder,
  planShards,
  payloadPage,
  planId,
  planRoute,
  readRenderHistory,
  verifyShardSet,
  writeJson,
  type PrerenderFile,
  type PrerenderPlan
} from './plan';

type Nitro = Parameters<NuxtHooks['nitro:init']>[0];
type WrittenRoute = NonNullable<Nitro['_prerenderedRoutes']>[number] & {
  duxtLinks?: string[];
  duxtAnalysis?: PageAnalysis;
};

const marker = '/__duxt_internal_prerender__';
const workerTransforms = Symbol.for('duxt.workerTransformExchange');
const stageName = fileURLToPath(
  new URL('./prerender-payload.server.ts', import.meta.url)
);
const registrationPlugin = fileURLToPath(
  new URL('./registered-routes.mjs', import.meta.url)
);

function prepareRoutes(
  nuxt: Nuxt,
  nitro: Nitro,
  seeds: Set<string>,
  buildId: string,
  clientAssets: string,
  diagrams: string | undefined,
  eligible: (path: string) => boolean,
  frozen?: PrerenderPlan,
  pageInputs?: PageInputs,
  inputsId?: string
): {
  plan: PrerenderPlan;
  slashed: ReadonlySet<string>;
  pageKeys?: ReadonlyMap<string, string>;
} {
  const { static: isStatic, prerender } = nitro.options;
  const resolved = (
    nuxt.options.appConfig.duxt as
      | { resolvedSources?: DuxtResolvedSource[] }
      | undefined
  )?.resolvedSources;
  if (!resolved?.length)
    throw new Error('Split prerender needs the resolved duxt sources.');

  const i18n = nuxt.options.i18n;
  const codes = servedLocaleCodes(nuxt);
  const strategy = i18n?.strategy ?? 'no_prefix';
  const defaultLocale = i18n?.defaultLocale || codes[0];
  const locales =
    strategy === 'no_prefix' || !codes.length ? [defaultLocale] : codes;
  const sectionTargets = duxtRedirectTables(nuxt).sectionTargets;
  const contentPaths = new Set<string>();
  // Linked with a slash under `i18n.trailingSlash`, unlike feed permalinks.
  const pagePaths = new Set<string>();

  if (prerender.crawlLinks) {
    for (const route of staticPages(nuxt.apps.default?.pages ?? [])) {
      seeds.add(route);
      pagePaths.add(planRoute(route));
    }
    const pages = readContentCache(
      nuxt,
      resolved.map(({ collection }) => collection),
      false,
      { shared: true }
    );
    if (!pages) throw new Error('No Content parse cache to inventory.');

    const byPath = new Map<string, Map<string, boolean>>();
    for (const page of pages) {
      const collections = byPath.get(page.path) ?? new Map<string, boolean>();
      collections.set(page.collection, Boolean(page.content.rawbody));
      byPath.set(page.path, collections);
    }
    // Pages that have one address for all readers have Markdown for each.
    const readers =
      isStatic && strategy === 'no_prefix' && servesChinese(codes) ? codes : [];
    for (const [path, collections] of byPath) {
      const served = (locale: string | undefined) =>
        sourcesForRoute(path, locale, resolved, duxtFallbackLocale(nuxt)).find(
          ({ collection }) => collections.has(collection)
        );
      for (const reader of readers) {
        const row = served(reader);
        if (row && collections.get(row.collection) && !sectionTargets[path])
          seeds.add(
            duxtMarkdownPath(duxtReaderPath(path, reader, defaultLocale, codes))
          );
      }
      for (const locale of locales) {
        const row = served(locale);
        if (!row) continue;
        const prefixed =
          locale &&
          strategy !== 'no_prefix' &&
          (strategy !== 'prefix_except_default' || locale !== defaultLocale);
        const publicPath = prefixed
          ? `/${locale}${path === '/' ? '' : path}`
          : path;
        const spellings =
          strategy === 'prefix_and_default' && locale === defaultLocale
            ? [publicPath, path]
            : [publicPath];
        for (const spelling of spellings) {
          if (sectionTargets[spelling]) continue;
          seeds.add(spelling);
          contentPaths.add(spelling);
          pagePaths.add(spelling);
          if (isStatic && collections.get(row.collection))
            seeds.add(duxtMarkdownPath(spelling));
        }
      }
    }

    // Without a prefix only the feed links a translation at an address of its
    // own. The selection is that of `duxtFeedItems` in
    // `server/utils/rss-pages.ts`: the export asks for exactly those pages.
    const feed =
      isStatic && strategy === 'no_prefix' ? feedPath(nuxt) : undefined;
    if (feed) {
      const latest = resolved.filter(({ isDefault }) => isDefault);
      for (const [path, collections] of byPath) {
        if (!path.startsWith(feed) || path === feed) continue;
        if (servesChinese(codes) && sectionTargets[path]) continue;
        for (const locale of codes) {
          if (locale === defaultLocale) continue;
          const row = sourcesForRoute(
            path,
            locale,
            latest,
            duxtFallbackLocale(nuxt)
          ).find(({ collection }) => collections.has(collection));
          const written = row && (row.locale ?? defaultLocale);
          if (!written || !sameLanguage(written, locale)) continue;
          const permalink = `/${locale}${path}`;
          seeds.add(permalink);
          contentPaths.add(permalink);
          if (collections.get(row.collection))
            seeds.add(duxtMarkdownPath(permalink));
        }
      }
    }
  }

  const ordered = [
    ...new Set([...seeds].filter((path) => !path.includes('?')).map(planRoute))
  ].filter(eligible);

  // The inventory is always ordered by locale and edition. Only the initial
  // assignment of pages to shards may use a different order.
  const pageKeys =
    !frozen && pageInputs?.groupTranslations
      ? new Map<string, string>()
      : undefined;
  const grouped = ordered
    .map((path) => {
      const localized = splitLocalePath(path, codes);
      const edition = routePrefix(localized.path, resolved);
      const family = localized.path.endsWith('.md')
        ? localized.path.slice(0, -3) || '/'
        : localized.path;
      pageKeys?.set(path, `${edition || 'unversioned'}\0${family}`);
      return {
        path,
        group: `${localized.locale ?? 'default'}/${edition || 'unversioned'}`,
        family: localized.path,
        key: `${localized.locale ?? ''}\0${edition}\0${family}`
      };
    })
    .sort((a, b) => pathOrder(a.key, b.key) || pathOrder(a.path, b.path));

  const paths = grouped.map(({ path }) => path);
  if (
    frozen &&
    (paths.length !== frozen.routes.length ||
      paths.some((path, index) => path !== frozen.routes[index]?.path))
  )
    throw new Error('The site no longer resolves to the same route inventory.');
  const routes: PrerenderPlan['routes'] =
    frozen?.routes ?? paths.map((path) => ({ path, owner: 1 }));
  if (pageInputs && !frozen) {
    for (const [index, entry] of grouped.entries()) {
      const local = pageInputs.byPath.get(entry.family);
      routes[index]!.group = entry.group;
      routes[index]!.input = local
        ? hashBytes(JSON.stringify(local))
        : contentPaths.has(entry.path)
          ? buildId
          : inputsId;
    }
  }
  return {
    pageKeys,
    plan: {
      version: 1,
      buildId,
      ...(pageInputs && { inputsId }),
      clientAssets,
      ...(diagrams && { diagrams }),
      preset: nitro.options.preset,
      parts: frozen?.parts ?? 1,
      routes
    },
    slashed: new Set(
      i18n?.trailingSlash
        ? paths.filter(
            (path) =>
              path !== '/' &&
              pagePaths.has(path) &&
              !ignored(`${path}/`, prerender.ignore)
          )
        : []
    )
  };
}

/** `feed.path` as the running site reads it: `app.config.ts` wins. */
function feedPath(nuxt: Nuxt): string | undefined {
  const config = readDuxtBuildConfig(
    nuxt.options._layers.flatMap(({ config }) => [
      config.rootDir,
      config.srcDir
    ])
  );
  const { feed } = nuxt.options.appConfig.duxt as Pick<DuxtBuildConfig, 'feed'>;
  return config?.feed?.path ?? feed?.path;
}

function eligibleRoutes(nuxt: Nuxt, nitro: Nitro) {
  const {
    static: isStatic,
    prerender,
    publicAssets,
    routeRules
  } = nitro.options;
  const sectionTargets = duxtRedirectTables(nuxt).sectionTargets;
  const ignore = [...prerender.ignore];
  const literalRules = new Map(
    Object.entries(routeRules).filter(([path]) => !/[:*]/.test(path))
  );
  const wildcardRules = Object.entries(routeRules)
    .filter(([path, rule]) => /[:*]/.test(path) && rule.prerender !== undefined)
    .sort(([a], [b]) => specificity(b) - specificity(a));
  return (path: string) => {
    if (!isStatic && sectionTargets[path]) return false;
    const allowed =
      literalRules.get(path)?.prerender ??
      wildcardRules.find(([pattern]) => routeMatches(pattern, path))?.[1]
        .prerender;
    if (allowed === false || ignored(path, ignore)) return false;
    return !publicAssets.some(({ dir, baseURL, fallthrough }) => {
      const base = (baseURL ?? '/').replace(/\/$/, '');
      if (!path.startsWith(`${base}/`)) return false;
      if (base && !fallthrough) return true;
      return (
        prerender.ignoreUnprefixedPublicAssets &&
        lstatSync(join(dir, path.slice(base.length)), {
          throwIfNoEntry: false
        })?.isFile()
      );
    });
  };
}

type Page = {
  path: string;
  children?: Page[];
  alias?: string | string[];
  _sync?: boolean;
};

function* staticPages(pages: Page[], parent = ''): Generator<string> {
  for (const page of pages) {
    if (page._sync) continue;
    if (page.path.includes(':')) continue;
    const path = page.path.startsWith('/')
      ? page.path
      : `${parent}/${page.path}`;
    yield path;
    for (const alias of [page.alias ?? []].flat())
      if (alias.startsWith('/') && !alias.includes(':')) yield alias;
    if (page.children) yield* staticPages(page.children, path);
  }
}

function specificity(path: string) {
  return path
    .split('/')
    .reduce(
      (weight, segment) => weight * 4 + (/^[:*]/.test(segment) ? 1 : 3),
      0
    );
}

function ignored(
  path: string,
  patterns: Nitro['options']['prerender']['ignore']
) {
  return patterns.some((pattern) =>
    typeof pattern === 'string'
      ? path.startsWith(pattern)
      : typeof pattern === 'function'
        ? pattern(path)
        : pattern.test(path)
  );
}

/**
 * A static host has no `/api/_nuxt_icon/`, so the browser asks the Iconify API.
 * The pages still render from the installed collections, because the API may
 * answer too late. `@nuxt/icon` picks its provider and the bundled collections
 * in its setup, before Nitro exists, so Nitro resolves the preset here.
 */
async function setStaticIconProvider(nuxt: Nuxt) {
  if (nuxt.options.icon?.provider) return;
  const { rootDir, compatibilityDate, nitro } = nuxt.options;
  const { options } = await resolvedNitro(nuxt, {
    rootDir,
    compatibilityDate,
    preset: nitro.preset,
    static: nitro.static
  });
  if (options.static)
    nuxt.options.icon = {
      ...nuxt.options.icon,
      provider: { server: 'server', client: 'iconify' }
    };
}

export function setupSplitPrerender(
  nuxt: Nuxt,
  command: DuxtPrerenderCommand,
  plan: PrerenderPlan | undefined,
  result: string,
  staging: string,
  stopped: Error
) {
  let buildId: string;
  let inputsId: string;
  let pageInputs: PageInputs | undefined;
  let parseDatabase: string | undefined;
  let clientAssets = plan?.clientAssets;
  let diagrams = plan?.diagrams;
  // Split sites with the page analysis hooks can read links and sitemap
  // entries on the renderer. Only the complete assembly can inspect them.
  const collectLinks =
    command.operation === 'render' && plan?.inputsId && plan.parts > 1;
  const rendered = new Map<string, { hash: string; analysis?: PageAnalysis }>();
  const pageCache = process.env.DUXT_PRERENDER_PAGE_CACHE || undefined;
  let buildStarted: number | undefined;
  let buildMs: number | undefined;
  nuxt.hook('build:before', () => {
    buildStarted = performance.now();
    // The bundlers need the memory, and the next reader comes after them.
    shareContentCache(nuxt);
  });
  const handover: SplitDiagrams = {};
  if (command.operation === 'inventory') {
    Object.assign(nuxt, { [planningBuild]: true });
    nuxt.hook('nitro:build:before', async () => {
      clientAssets = await captureClient(nuxt, result);
    });
    handover.keep = (drawn) => {
      diagrams = captureDiagrams(result, drawn);
    };
  } else if (diagrams)
    handover.take = restoreDiagrams.bind(null, resolve(command.plan), diagrams);
  Object.assign(nuxt, { [splitDiagrams]: handover });
  nuxt.hook('modules:before', async () => {
    await setStaticIconProvider(nuxt);
    parseDatabase = separateParseCache(
      nuxt,
      plan
        ? join(resolve(command.plan), 'parsed-content.sqlite')
        : (process.env.DUXT_PRERENDER_CONTENT_CACHE ??
            join(result, 'parsed-content.sqlite'))
    );
    if (
      !collectLinks &&
      command.operation !== 'assemble' &&
      nuxt.options.linkChecker
    )
      nuxt.options.linkChecker.runOnBuild = false;
    nuxt.options.plugins.push({ src: stageName, mode: 'server' });
    nuxt.options.nitro.output = {
      dir: command.operation === 'assemble' ? result : join(staging, 'nitro')
    };
    nuxt.hooks.beforeEach(({ name }) => {
      if (name !== 'modules:done') return;
      nuxt.hooks.hookOnce('modules:done', () => {
        // Content has just filled its cache, and nothing writes to it later.
        shareContentCache(nuxt);
        const omit = [staging, resolve(command.plan)];
        if (command.operation !== 'inventory')
          omit.push(resolve(command.output));
        if (command.operation === 'assemble')
          omit.push(resolve(command.shards));
        const preset = nuxt.options.nitro.preset;
        const policy = (
          nuxt as Nuxt & {
            [pageInputPolicy]?: PageInputPolicy;
          }
        )[pageInputPolicy];
        const manifest = policy && resolvedContent(nuxt);
        pageInputs = manifest && policy?.(nuxt, manifest);
        inputsId = splitBuildId(nuxt, preset, omit);
        buildId = pageInputs
          ? splitBuildId(nuxt, preset, omit, {
              dump: pageInputs.dump,
              content: pageInputs.content,
              ignoreWorkspaceFile:
                pageInputs.ignoreWorkspaceFile ?? (() => false),
              remoteIdentity: pageInputs.remoteIdentity ?? (() => undefined)
            })
          : inputsId;
        if (
          plan &&
          (inputsId !== (plan.inputsId ?? plan.buildId) ||
            buildId !== plan.buildId)
        )
          throw new Error(
            `Build inputs differ from the inventory (${inputsId} instead of ${plan.inputsId ?? plan.buildId}).`
          );
        nuxt.options.buildId = buildId;
        nuxt.options.runtimeConfig.app.buildId = buildId;
      });
    });
  });

  nuxt.hook('nitro:init', (nitro) => {
    // Only `nuxt generate` sets this flag. `@nuxtjs/i18n` reads it in its own
    // `nitro:init` hook to keep `/` out of a static `prefix` export. This hook
    // is registered before the modules load, so it runs first.
    if (nitro.options.static) nuxt.options.nitro.static = true;
    const exchange: {
      output?: string;
      inputs?: string[];
      ready?: Promise<void>;
    } = {};
    if (command.operation === 'render') {
      const transforms = 'worker-transforms.json';
      const stagedTransforms = join(staging, transforms);
      exchange.output = stagedTransforms;
      Object.assign(nitro, { [workerTransforms]: exchange });
      nuxt.hook('close', async () => {
        await exchange.ready;
        if (
          existsSync(stagedTransforms) &&
          existsSync(join(result, 'part.json'))
        )
          renameSync(stagedTransforms, join(result, transforms));
      });
      if (plan?.inputsId)
        Object.assign(nitro, {
          [Symbol.for('duxt.capturePrerenderLinks')]: true
        });
    } else if (
      command.operation === 'assemble' &&
      plan &&
      !command.waitForShards
    ) {
      // When the shards are still in flight, prepare any Worker transforms
      // from this runner's own compiled modules during prerenderer setup.
      exchange.inputs = Array.from({ length: plan.parts }, (_, index) =>
        join(
          resolve(command.shards),
          String(index + 1),
          'worker-transforms.json'
        )
      );
      Object.assign(nitro, { [workerTransforms]: exchange });
    }
    const snapshot = plan ? resolve(command.plan) : result;
    const publicDir = nitro.options.output.publicDir;
    const registrations = join(staging, 'registered-routes');
    const discovered = new Set<string>();
    const unavailable = new Set<string>();
    const missing = new Set<string>();
    let cached: ReturnType<typeof takeCachedPages> | undefined;
    let eligible: ReturnType<typeof eligibleRoutes>;
    // This runs after the site's and Nuxt's route hooks, while the seed set is still mutable.
    nitro.hooks.afterEach(({ name, args }) => {
      if (name !== 'prerender:routes') return;
      if (buildStarted !== undefined)
        buildMs = Math.max(1, Math.round(performance.now() - buildStarted));
      const seeds = args.at(-1) as Set<string>;
      if (!clientAssets) throw new Error('Missing client asset snapshot.');
      eligible = eligibleRoutes(nuxt, nitro);
      const {
        plan: actual,
        slashed,
        pageKeys
      } = prepareRoutes(
        nuxt,
        nitro,
        seeds,
        buildId,
        clientAssets,
        diagrams,
        eligible,
        plan,
        pageInputs,
        inputsId
      );
      // The last reader before the renderer is bundled and the pages render.
      shareContentCache(nuxt, false);
      if (command.operation === 'inventory') {
        if (parseDatabase)
          snapshotParseCache(
            parseDatabase,
            join(result, 'parsed-content.sqlite')
          );
        writeSourceSnapshotTags();
        const reuse =
          pageCache && pageInputs
            ? samplePageCache(
                actual,
                pageCache,
                process.env.DUXT_PRERENDER_PAGE_CACHE_SEED ?? actual.inputsId!
              )
            : new Set<string>();
        const historyPath = process.env.DUXT_PRERENDER_RENDER_HISTORY;
        const history = historyPath
          ? readRenderHistory(historyPath, actual.preset)
          : new Map<string, number>();
        const shards = planShards(
          actual.routes.map(({ path }) => path),
          { ...command, pageKeys },
          history,
          reuse,
          nitro.options.prerender.concurrency
        );
        actual.parts = shards.parts;
        for (const [index, assignment] of shards.routes.entries())
          Object.assign(actual.routes[index]!, assignment);
        writeJson(join(result, 'plan.json'), actual);
        throw stopped;
      }
      if (!plan || planId(plan) !== planId(actual))
        throw new Error(
          'The site no longer resolves to the same route inventory.'
        );

      restoreClient(nuxt, snapshot, plan.clientAssets);

      seeds.clear();
      if (command.operation === 'render') {
        const verifiedAt = performance.now();
        cached = takeCachedPages(plan, command.part, pageCache);
        if (pageCache)
          console.log(
            `Verified ${cached.reuse.size} reused pages in ${Math.round(performance.now() - verifiedAt)} ms.`
          );
        const owned = plan.routes
          .filter(
            ({ owner, path }) =>
              owner === command.part && !cached!.reuse.has(path)
          )
          .map(({ path }) => path);
        const requests = new Map(
          owned.map((path) => [path, slashed.has(path) ? `${path}/` : path])
        );
        const planned = new Set(plan.routes.map(({ path }) => path));
        for (const request of requests.values()) seeds.add(request);
        nitro.options.prerender.ignore.push((path) => {
          if ((!owned.length && path === marker) || path.includes('?'))
            return true;
          const route = planRoute(path);
          // Both spellings of a page would write the same file.
          const request = requests.get(route);
          if (request !== undefined) return decodeURI(path) !== request;
          const page = payloadPage(route) ?? route;
          if (requests.has(page) || generatedAsset(route)) return false;
          if (planned.has(page) || !eligible(route)) return true;
          discovered.add(route);
          return false;
        });
      }
      // An empty shard and assembly both need Nitro's prerender lifecycle without fetching a page.
      if (!seeds.size) {
        seeds.add(marker);
        nitro.options.prerender.ignore.push(marker);
      }
    });

    if (plan && command.operation === 'render') {
      if (collectLinks) {
        nitro.hooks.beforeEach(({ name, args }) => {
          if (name !== 'prerender:generate') return;
          const page = args.at(-2) as WrittenRoute;
          if (!page.fileName?.endsWith('.html') || !page.contents) return;
          page.duxtAnalysis = {};
          rendered.set(planRoute(page.route), {
            hash: hashBytes(page.contents)
          });
        });
      }
      nitro.hooks.afterEach(({ name, args }) => {
        if (name !== 'prerender:generate') return;
        const generated = args.at(-2) as WrittenRoute;
        const route = planRoute(generated.route);
        const page = rendered.get(route);
        // A sitemap entry holds the route as it was written, and assembly
        // names a page by its planned route: another spelling is read again.
        if (page && generated.duxtAnalysis)
          page.analysis =
            generated.route === route
              ? generated.duxtAnalysis
              : { links: generated.duxtAnalysis.links };
        if (!discovered.has(route)) return;
        // A successful probe would have produced a file in the ordinary crawl.
        if (generated.error || generated.skip) unavailable.add(route);
        else missing.add(route);
        generated.skip = true;
      });
      nitro.hooks.hook('prerender:config', (config) => {
        const plugin = join(staging, 'registered-routes.mjs');
        copyFileSync(registrationPlugin, plugin);
        writeFileSync(`${registrations}.json`, JSON.stringify(registrations));
        config.plugins = [...(config.plugins ?? []), plugin];
      });
      nitro.hooks.beforeEach(({ name, args }) => {
        if (name !== 'prerender:done') return;
        const { prerenderedRoutes, failedRoutes } = args.at(-1) as {
          prerenderedRoutes: WrittenRoute[];
          failedRoutes: WrittenRoute[];
        };
        if (nitro.options.prerender.failOnError && failedRoutes.length)
          throw new Error(
            `Prerender failed for ${failedRoutes.map(({ route }) => route).join(', ')}`
          );
        const capturedAt = performance.now();
        const records = capturePart(
          plan,
          command.part,
          prerenderedRoutes,
          publicDir,
          result,
          cached,
          pageCache
        );
        console.log(
          `Recorded and validated ${records.length} shard outputs in ${Math.round(performance.now() - capturedAt)} ms.`
        );
        checkDiscoveredRoutes(
          plan,
          records,
          registrations,
          eligible,
          missing,
          unavailable
        );
        // A hook may have rewritten the HTML. Carry analysis only for
        // fresh, unchanged bytes. Cache samples always get a fresh parse.
        const analyses: [string, string, PageAnalysis][] = [];
        for (const { route, hash, cache } of records) {
          const page = rendered.get(route);
          const stored = page?.hash === hash && storable(page.analysis);
          if (!cache && stored) analyses.push([route, hash, stored]);
        }
        writeJson(join(result, 'part.json'), {
          ...(analyses.length && {
            linkHashes: Object.fromEntries(writePageAnalysis(result, analyses))
          }),
          version: 1,
          plan: planId(plan),
          part: command.part,
          clientAssets: plan.clientAssets,
          ...(buildMs !== undefined && { buildMs }),
          routes: records
        });
        throw stopped;
      });
    }

    if (plan && command.operation === 'assemble') {
      // As in an unsplit build, the prerenderer is compiled before the pages
      // exist: its asset manifest would otherwise read every page once more.
      nitro.hooks.hook('prerender:init', (renderer) => {
        renderer.hooks.hook('compiled', async () => {
          if (command.waitForShards) {
            const started = performance.now();
            await awaitShardSet(
              plan,
              resolve(command.shards),
              command.waitForShards
            );
            console.log(
              `Waited for and verified all ${plan.parts} shards in ${Math.round(performance.now() - started)} ms.`
            );
          }
          const assembledAt = performance.now();
          const extracted = new Map<string, PageAnalysis>();
          const records = assembleParts(
            plan,
            resolve(command.shards),
            publicDir,
            plan.clientAssets,
            pageCache,
            extracted
          );
          const written = new Set(records.map(({ route }) => route));
          if (plan.inputsId) validateCacheSamples(plan, records);
          if (!nitro._prerenderMeta)
            throw new Error('Missing Nitro prerender metadata.');
          const known = plan.inputsId
            ? readPageAnalysis(plan, pageCache)
            : undefined;
          const analysed = new Map<PrerenderFile, PageAnalysis>();
          const counts = { reused: 0, parsed: 0 };
          const routes = new Map<PrerenderFile, WrittenRoute>();
          let fromShards = 0;
          const generate = async (
            record: PrerenderFile,
            reuse: boolean,
            staged?: PageAnalysis
          ) => {
            const html = record.contentType.includes('html');
            const contents = html
              ? readFileSync(join(publicDir, record.fileName), 'utf8')
              : undefined;
            if (contents !== undefined)
              validatePayload(record.route, contents, written);
            const before = html ? known?.get(record.route) : undefined;
            const cached = reuse && before?.hash === record.hash;
            const analysis: PageAnalysis | undefined =
              html && known ? (cached ? before.value : {}) : undefined;
            if (analysis) counts[cached ? 'reused' : 'parsed']++;
            if (analysis && !cached && staged) {
              Object.assign(analysis, staged);
              fromShards++;
            }
            const route = {
              ...record,
              fileName: `/${record.fileName}`,
              contents,
              ...(analysis && { duxtAnalysis: analysis })
            };
            await nitro.hooks.callHook('prerender:generate', route, nitro);
            route.contents = undefined;
            delete route.duxtAnalysis;
            routes.set(record, route);
            const stored = cached ? analysis : storable(analysis);
            if (stored && Object.keys(stored).length)
              analysed.set(record, stored);
            return analysis;
          };
          // A page rendered again to the bytes of its cached copy shows whether
          // the cached analysis is still what a parse of those bytes yields.
          // Without such a page, or with one that differs, nothing is reused.
          let compared = 0;
          let differing = 0;
          for (const record of records) {
            const before = known?.get(record.route);
            if (record.cache !== 'sample' || before?.hash !== record.hash)
              continue;
            compared++;
            if (!isDeepStrictEqual(await generate(record, false), before.value))
              differing++;
          }
          const trusted = compared > 0 && differing === 0;
          if (differing)
            console.warn(
              `The cached analysis of ${differing} sampled pages differs from a fresh one: every page is analysed again.`
            );
          // Check a fresh page per shard, group and kind of analysis through
          // the assembly hooks. A disagreement discards all staged analyses.
          // Always run the hooks for every page, including redirects.
          const groups = new Map<string, string>();
          for (const { path, owner, group } of plan.routes) {
            const staged = extracted.get(path);
            if (staged)
              groups.set(
                path,
                JSON.stringify([owner, group, Object.keys(staged).sort()])
              );
          }
          const checked = new Set<string>();
          let mismatch = false;
          for (const record of records) {
            const group = groups.get(record.route);
            if (!group || checked.has(group)) continue;
            const actual = await generate(record, false);
            for (const [name, value] of Object.entries(
              extracted.get(record.route)!
            ))
              if (!isDeepStrictEqual(actual?.[name], value)) mismatch = true;
            checked.add(group);
          }
          if (mismatch)
            console.warn(
              'Shard page analysis differs. Analysing every page again in assembly.'
            );
          for (const record of records) {
            if (routes.has(record)) continue;
            const group = groups.get(record.route);
            const staged =
              !mismatch && group && checked.has(group)
                ? extracted.get(record.route)
                : undefined;
            await generate(record, trusted, staged);
          }
          if (checked.size)
            console.log(
              `Shard page analysis: ${fromShards} pages, ${checked.size} groups compared.`
            );
          for (const record of records) {
            const route = routes.get(record)!;
            nitro._prerenderedRoutes!.push(route);
            nitro._prerenderMeta[route.fileName!] = {
              contentType: record.contentType
            };
          }
          if (known) {
            // The receipt names each stored line, so that the next build can
            // tell the analysis this generation validated from any other.
            writePageCacheReceipt(
              result,
              plan,
              records,
              writePageAnalysis(
                result,
                [...analysed].map(([{ route, hash }, value]) => [
                  route,
                  hash,
                  value
                ])
              )
            );
            console.log(
              `Page analysis: ${counts.reused} reused, ${counts.parsed} parsed.`
            );
          }
          console.log(
            `Verified shard outputs and prepared site checks in ${Math.round(performance.now() - assembledAt)} ms.`
          );
        });
      });
    }
  });
}

/** Only what survives the file unchanged may come back from it. */
function storable(analysis: PageAnalysis | undefined) {
  if (!analysis || !Object.keys(analysis).length) return;
  const stored = JSON.parse(JSON.stringify(analysis)) as PageAnalysis;
  return isDeepStrictEqual(stored, analysis) ? stored : undefined;
}

export function capturePart(
  plan: PrerenderPlan,
  part: number,
  routes: WrittenRoute[],
  publicDir: string,
  result: string,
  cached: ReturnType<typeof takeCachedPages> | undefined,
  pageCache: string | undefined
) {
  const required = new Set(
    plan.routes.filter(({ owner }) => owner === part).map(({ path }) => path)
  );
  const records = new Map<string, PrerenderFile>();
  const paths = new Set<string>();
  mkdirSync(join(result, 'public'), { recursive: true });
  for (const written of routes) {
    if (!written.fileName || !written.contentType)
      throw new Error(`Missing output record for ${written.route}`);
    const route = planRoute(written.route);
    const fileName = partFileName(written.fileName);
    if (records.has(route) || paths.has(fileName))
      throw new Error(`Overlapping route output: ${route} (${fileName})`);
    const source = join(publicDir, fileName);
    copyOutput(source, join(result, 'public', fileName));
    records.set(route, {
      route,
      fileName,
      contentType: written.contentType,
      hash: hashBytes(readShared(source)),
      ...(written.duxtLinks && {
        assets: [
          ...new Set(
            written.duxtLinks
              .filter((path) => generatedAsset(path) && !path.includes('?'))
              .map(planRoute)
          )
        ].sort()
      }),
      ...(written.generateTimeMS !== undefined && {
        renderMs: Math.max(1, written.generateTimeMS)
      })
    });
    paths.add(fileName);
    required.delete(route);
  }
  if (cached) {
    verifyCachedSamples(
      cached.sample,
      records,
      process.env.DUXT_PRERENDER_PAGE_CACHE_REJECT
    );
    for (const route of cached.sample.keys())
      records.get(route)!.cache = 'sample';
    for (const [page, files] of cached.reuse) {
      for (const file of files) {
        const existing = records.get(file.route);
        if (existing) {
          if (existing.hash !== file.hash)
            throw new Error(
              `Conflicting cached and rendered output for ${file.route}`
            );
          continue;
        }
        if (paths.has(file.fileName))
          throw new Error(`Overlapping cached output file ${file.fileName}`);
        if (!cacheSource(pageCache!, file.fileName))
          throw new Error(`Cached output disappeared: ${file.fileName}`);
        // The assembly restores the same cache generation: these bytes need
        // not travel there through the shard as well.
        records.set(file.route, {
          ...file,
          origin: 'cache',
          ...(file.route === page && { cache: 'hit' as const })
        });
        paths.add(file.fileName);
      }
      required.delete(page);
    }
  }
  if (required.size)
    throw new Error(`Shard ${part} did not write ${[...required].join(', ')}`);
  if (plan.inputsId) validateStaticImages(part, records);
  validatePayloads(records, ({ origin, fileName }) =>
    origin
      ? cacheSource(pageCache!, fileName)!
      : join(result, 'public', fileName)
  );
  return [...records.values()].sort((a, b) => pathOrder(a.route, b.route));
}

// A timed-out image may leave no file and no output record. Check the
// references that Nitro captured for each page, within its own shard.
function validateStaticImages(
  part: number,
  files: ReadonlyMap<string, PrerenderFile>
) {
  for (const { route, assets } of files.values()) {
    for (const asset of assets ?? []) {
      if (!asset.startsWith('/_og/s/')) continue;
      const image = files.get(asset);
      if (
        image?.fileName !== asset.slice(1) ||
        !image.contentType.startsWith('image/')
      )
        throw new Error(
          `Shard ${part} is missing the static Open Graph image ${asset} for ${route}.`
        );
    }
  }
}

function validateCacheSamples(plan: PrerenderPlan, files: PrerenderFile[]) {
  const byRoute = new Map(files.map((file) => [file.route, file.cache]));
  const sampled = new Set(
    plan.routes
      .filter(({ path }) => byRoute.get(path) === 'sample')
      .map(({ group }) => group)
  );
  for (const { path, group } of plan.routes) {
    if (byRoute.get(path) === 'hit' && !sampled.has(group))
      throw new Error(`Page cache hits in ${group} have no fresh comparison.`);
  }
  console.log(
    `Rendered page cache: ${files.filter(({ cache }) => cache === 'hit').length} reused, ${sampled.size} groups compared.`
  );
}

export function assembleParts(
  plan: PrerenderPlan,
  shards: string,
  publicDir: string,
  client: string,
  pageCache?: string,
  extracted?: Map<string, PageAnalysis>
) {
  const owners = new Map(plan.routes.map(({ path, owner }) => [path, owner]));
  const records = new Map<string, PrerenderFile>();
  const paths = new Map<string, string>();
  for (const { directory, part } of verifyShardSet(plan, shards)) {
    const index = part.part;
    if (part.clientAssets !== client)
      throw new Error(`Shard ${index} has different client assets.`);
    const analysis =
      extracted && plan.inputsId && part.linkHashes
        ? readAnalysisLines(
            directory,
            new Map(
              Object.entries(part.linkHashes).map(([route, analysis]) => [
                route,
                { analysis }
              ])
            )
          )
        : undefined;
    const found = new Map<string, PrerenderFile>();
    for (const record of part.routes) {
      const owner = owners.get(payloadPage(record.route) ?? record.route);
      if (owner !== index && (owner || !generatedAsset(record.route)))
        throw new Error(`Unexpected route in shard ${index}: ${record.route}`);
      if (found.has(record.route))
        throw new Error(`Duplicate route in shard ${index}: ${record.route}`);
      found.set(record.route, record);
      if (record.origin && !pageCache)
        throw new Error(
          `Shard ${index} needs the page cache: ${record.fileName}`
        );
      const source = record.origin
        ? cacheSource(pageCache!, record.fileName)
        : join(directory, 'public', record.fileName);
      const data = source ? readRegularFile(source, readShared) : undefined;
      if (!source || !data || hashBytes(data) !== record.hash)
        throw new Error(
          `Missing or modified output in shard ${index}: ${record.fileName}`
        );
      const existing = records.get(record.route);
      if (existing) {
        if (
          owner ||
          existing.hash !== record.hash ||
          existing.fileName !== record.fileName ||
          existing.contentType !== record.contentType
        )
          throw new Error(`Conflicting output for ${record.route}`);
        continue;
      }
      if (paths.has(record.fileName))
        throw new Error(`Overlapping output file ${record.fileName}`);
      paths.set(record.fileName, record.route);
      records.set(record.route, record);
      const page = analysis?.get(record.route);
      if (page?.hash === record.hash && !record.origin && !record.cache)
        extracted?.set(record.route, page.value);
      const destination = join(publicDir, record.fileName);
      mkdirSync(dirname(destination), { recursive: true });
      try {
        // The verified file itself, where the file system can link it: the
        // site needs no second copy of every page.
        linkSync(source, destination);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw error;
        writeFileSync(destination, data, { flag: 'wx' });
      }
    }
    if (plan.inputsId) validateStaticImages(index, found);
    const supplied = new Set(publicFiles(join(directory, 'public')));
    for (const { fileName, origin } of part.routes)
      if (!origin) supplied.delete(fileName);
    if (supplied.size)
      throw new Error(`Unrecorded shard output: ${[...supplied].join(', ')}`);
  }
  const missing = [...owners.keys()].filter((route) => !records.has(route));
  if (missing.length)
    throw new Error(`Incomplete prerender, missing ${missing.join(', ')}`);
  return [...records.values()].sort((a, b) => pathOrder(a.route, b.route));
}

function* publicFiles(root: string, current = root): Generator<string> {
  for (const entry of readdirSync(current, { withFileTypes: true })) {
    const path = join(current, entry.name);
    if (entry.isDirectory()) yield* publicFiles(root, path);
    else yield relative(root, path);
  }
}

function copyOutput(source: string, destination: string) {
  mkdirSync(dirname(destination), { recursive: true });
  if (existsSync(destination))
    throw new Error(`Conflicting output file ${destination}`);
  copyFileSync(source, destination, constants.COPYFILE_EXCL);
}

function validatePayloads(
  records: ReadonlyMap<string, PrerenderFile>,
  locate: (record: PrerenderFile) => string
) {
  for (const record of records.values()) {
    if (!record.contentType.includes('html')) continue;
    validatePayload(
      record.route,
      readFileSync(locate(record), 'utf8'),
      records
    );
  }
}

function validatePayload(
  route: string,
  html: string,
  written: { has(path: string): boolean }
) {
  const prefix = route === '/' ? '' : route;
  if (
    /(?:href|data-src)="[^"?]+\/_payload\.(?:json|js)(?:[?"])/.test(html) &&
    !written.has(`${prefix}/_payload.json`) &&
    !written.has(`${prefix}/_payload.js`)
  )
    throw new Error(`Missing Nuxt payload for ${route}`);
}

/** What the pages registered. A renderer that left no list fails the shard. */
function registeredRoutes(receipts: string) {
  try {
    const read = (name: string) => readFileSync(join(receipts, name), 'utf8');
    const renderers = new Set(read('renderers').trim().split('\n'));
    const routes = [...renderers].flatMap((id) => {
      const list: unknown = JSON.parse(read(`${id}.json`));
      if (!Array.isArray(list) || list.some((item) => typeof item !== 'string'))
        throw new TypeError(`${id}.json is not a list of routes`);
      return list as string[];
    });
    if (readdirSync(receipts).length > renderers.size + 1)
      throw new Error('a renderer left one without signing up');
    return routes;
  } catch (cause) {
    throw new Error(
      `Cannot tell which routes the pages of this shard register: ${(cause as Error).message}.`,
      { cause }
    );
  }
}

function checkDiscoveredRoutes(
  plan: PrerenderPlan,
  records: PrerenderFile[],
  receipts: string,
  eligible: (path: string) => boolean,
  missing: Set<string>,
  unavailable: ReadonlySet<string>
) {
  const written = new Set(records.map(({ route }) => route));
  const planned = new Set(plan.routes.map(({ path }) => path));
  for (const encoded of registeredRoutes(receipts)) {
    const path = decodeURIComponent(encoded);
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('?'))
      continue;
    const route = planRoute(path);
    if (
      !eligible(route) ||
      unavailable.has(route) ||
      written.has(route) ||
      planned.has(payloadPage(route) ?? route)
    )
      continue;
    if (route.startsWith('/_og/')) continue;
    missing.add(route);
  }
  if (missing.size)
    throw new Error(
      `Prerender discovered routes outside the inventory: ${[...missing].sort().join(', ')}. Add these routes to the build-time prerender route list.`
    );
}
