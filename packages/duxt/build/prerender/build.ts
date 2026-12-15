import {
  constants,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Nuxt, NuxtHooks } from '@nuxt/schema';
import {
  duxtMarkdownPath,
  localeCodesOf,
  splitLocalePath
} from '../../app/utils/locale-path';
import { duxtRedirectTables } from '../../modules/redirects';
import { readContentCache } from '../content/content-cache';
import { routeMatches } from '../sources/editions';
import {
  routePrefix,
  sourcesForRoute,
  type DuxtResolvedSource
} from '../sources/sources-resolve';
import type { DuxtPrerenderCommand } from '../cli/cli';
import { captureClient, restoreClient, splitBuildId } from './inputs';
import { setupPrerenderHighlight } from './highlight';
import { writeSourceSnapshotTags } from './source-snapshot';
import {
  hashBytes,
  partFileName,
  payloadPage,
  planId,
  planRoute,
  verifyShardSet,
  writeJson,
  type PrerenderFile,
  type PrerenderPlan
} from './plan';

type Nitro = Parameters<NuxtHooks['nitro:init']>[0];
type WrittenRoute = NonNullable<Nitro['_prerenderedRoutes']>[number];

const marker = '/__duxt_internal_prerender__';
const stageName = fileURLToPath(
  new URL('./prerender-payload.server.ts', import.meta.url)
);

function prepareRoutes(
  nuxt: Nuxt,
  nitro: Nitro,
  seeds: Set<string>,
  parts: number,
  buildId: string,
  clientAssets: string,
  eligible: (path: string) => boolean
): PrerenderPlan {
  const { static: isStatic, prerender } = nitro.options;
  const resolved = (
    nuxt.options.appConfig.duxt as
      | { resolvedSources?: DuxtResolvedSource[] }
      | undefined
  )?.resolvedSources;
  if (!resolved?.length)
    throw new Error('Split prerender needs the resolved duxt sources.');

  const i18n = nuxt.options.i18n;
  const codes = [
    ...new Set(
      nuxt.options._layers.flatMap(({ config }) =>
        localeCodesOf((config as { i18n?: typeof i18n }).i18n?.locales)
      )
    )
  ];
  const strategy = i18n?.strategy ?? 'no_prefix';
  const defaultLocale = i18n?.defaultLocale || codes[0];
  const locales =
    strategy === 'no_prefix' || !codes.length ? [defaultLocale] : codes;
  const sectionTargets = duxtRedirectTables(nuxt).sectionTargets;

  if (prerender.crawlLinks) {
    for (const route of staticPages(nuxt.apps.default?.pages ?? []))
      seeds.add(route);
    const pages = readContentCache(
      nuxt,
      resolved.map(({ collection }) => collection)
    );
    if (!pages) throw new Error('No Content parse cache to inventory.');

    const byPath = new Map<string, Map<string, boolean>>();
    for (const page of pages) {
      const collections = byPath.get(page.path) ?? new Map<string, boolean>();
      collections.set(page.collection, Boolean(page.content.rawbody));
      byPath.set(page.path, collections);
    }
    for (const [path, collections] of byPath) {
      for (const locale of locales) {
        const row = sourcesForRoute(path, locale, resolved).find(
          ({ collection }) => collections.has(collection)
        );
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
          if (isStatic && collections.get(row.collection))
            seeds.add(duxtMarkdownPath(spelling));
        }
      }
    }
  }

  const ordered = [
    ...new Set([...seeds].filter((path) => !path.includes('?')).map(planRoute))
  ].filter(eligible);

  // Keep the locale and edition next to one another before dividing the work.
  const grouped = ordered
    .map((path) => {
      const localized = splitLocalePath(path, codes);
      const edition = routePrefix(localized.path, resolved);
      const family = localized.path.endsWith('.md')
        ? localized.path.slice(0, -3) || '/'
        : localized.path;
      return { path, key: `${localized.locale ?? ''}\0${edition}\0${family}` };
    })
    .sort((a, b) => compare(a.key, b.key) || compare(a.path, b.path));

  return {
    version: 1,
    buildId,
    clientAssets,
    preset: nitro.options.preset,
    parts,
    routes: grouped.map(({ path }, index) => ({
      path,
      owner: Math.min(parts, 1 + Math.floor((index * parts) / grouped.length))
    }))
  };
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

const compare = (a: string, b: string) => (a < b ? -1 : Number(a > b));
const generatedAsset = (path: string) =>
  /^\/(?:_og\/(?:s|d)\/|_ipx\/|_i18n\/|__nuxt_island\/)/.test(path);

export function setupSplitPrerender(
  nuxt: Nuxt,
  command: DuxtPrerenderCommand,
  plan: PrerenderPlan | undefined,
  result: string,
  staging: string,
  stopped: Error
) {
  let buildId: string;
  let clientAssets = plan?.clientAssets;
  if (command.operation === 'inventory') {
    nuxt.hook('nitro:build:before', async () => {
      clientAssets = await captureClient(nuxt, result);
    });
  }
  nuxt.hook('modules:before', () => {
    setupPrerenderHighlight(nuxt);
    if (command.operation !== 'assemble' && nuxt.options.linkChecker)
      nuxt.options.linkChecker.runOnBuild = false;
    nuxt.options.plugins.push({ src: stageName, mode: 'server' });
    nuxt.options.nitro.output = {
      dir: command.operation === 'assemble' ? result : join(staging, 'nitro')
    };
    nuxt.hooks.beforeEach(({ name }) => {
      if (name !== 'modules:done') return;
      nuxt.hooks.hookOnce('modules:done', () => {
        const omit = [staging, resolve(command.plan)];
        if (command.operation !== 'inventory')
          omit.push(resolve(command.output));
        if (command.operation === 'assemble')
          omit.push(resolve(command.shards));
        buildId = splitBuildId(nuxt, nuxt.options.nitro.preset, omit);
        if (plan && buildId !== plan.buildId)
          throw new Error(
            `Build inputs differ from the inventory (${buildId} instead of ${plan.buildId}).`
          );
        nuxt.options.buildId = buildId;
        nuxt.options.runtimeConfig.app.buildId = buildId;
      });
    });
  });

  nuxt.hook('nitro:init', (nitro) => {
    const snapshot = plan ? resolve(command.plan) : result;
    const publicDir = nitro.options.output.publicDir;
    const registrations = join(staging, 'registered-routes.json');
    const discovered = new Set<string>();
    const unavailable = new Set<string>();
    const missing = new Set<string>();
    let eligible: ReturnType<typeof eligibleRoutes>;
    // This runs after the site's and Nuxt's route hooks, while the seed set is still mutable.
    nitro.hooks.afterEach(({ name, args }) => {
      if (name !== 'prerender:routes') return;
      const seeds = args.at(-1) as Set<string>;
      if (!clientAssets) throw new Error('Missing client asset snapshot.');
      eligible = eligibleRoutes(nuxt, nitro);
      const actual = prepareRoutes(
        nuxt,
        nitro,
        seeds,
        plan?.parts ?? (command.operation === 'inventory' ? command.parts : 1),
        buildId,
        clientAssets,
        eligible
      );
      if (command.operation === 'inventory') {
        writeSourceSnapshotTags();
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
        const owned = plan.routes
          .filter(({ owner }) => owner === command.part)
          .map(({ path }) => path);
        const allowed = new Set(owned);
        const planned = new Set(plan.routes.map(({ path }) => path));
        for (const route of owned) seeds.add(route);
        nitro.options.prerender.ignore.push((path) => {
          if ((!owned.length && path === marker) || path.includes('?'))
            return true;
          const route = planRoute(path);
          const page = payloadPage(route) ?? route;
          if (allowed.has(page) || generatedAsset(route)) return false;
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
      nitro.hooks.afterEach(({ name, args }) => {
        if (name !== 'prerender:generate') return;
        const generated = args.at(-2) as WrittenRoute;
        const route = planRoute(generated.route);
        if (!discovered.has(route)) return;
        // A successful probe would have produced a file in the ordinary crawl.
        if (generated.error || generated.skip) unavailable.add(route);
        else missing.add(route);
        generated.skip = true;
      });
      nitro.hooks.hook('prerender:config', (config) => {
        const plugin = join(staging, 'registered-routes.mjs');
        writeFileSync(plugin, registrationPlugin(registrations));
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
        const records = capturePart(
          plan,
          command.part,
          prerenderedRoutes,
          publicDir,
          result
        );
        checkDiscoveredRoutes(
          plan,
          records,
          registrations,
          eligible,
          missing,
          unavailable
        );
        writeJson(join(result, 'part.json'), {
          version: 1,
          plan: planId(plan),
          part: command.part,
          clientAssets: plan.clientAssets,
          routes: records
        });
        throw stopped;
      });
    }

    if (plan && command.operation === 'assemble') {
      nitro.hooks.hook('prerender:init', async () => {
        const records = assembleParts(
          plan,
          resolve(command.shards),
          publicDir,
          plan.clientAssets
        );
        for (const record of records) {
          const contents = record.contentType.includes('html')
            ? readFileSync(join(publicDir, record.fileName), 'utf8')
            : undefined;
          const route = {
            ...record,
            fileName: `/${record.fileName}`,
            contents
          };
          await nitro.hooks.callHook('prerender:generate', route, nitro);
          route.contents = undefined;
          nitro._prerenderedRoutes!.push(route);
          if (!nitro._prerenderMeta)
            throw new Error('Missing Nitro prerender metadata.');
          nitro._prerenderMeta[route.fileName] = {
            contentType: record.contentType
          };
        }
      });
    }
  });
}

function capturePart(
  plan: PrerenderPlan,
  part: number,
  routes: WrittenRoute[],
  publicDir: string,
  result: string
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
      hash: hashBytes(readFileSync(source))
    });
    paths.add(fileName);
    required.delete(route);
  }
  if (required.size)
    throw new Error(`Shard ${part} did not write ${[...required].join(', ')}`);
  validatePayloads(records, join(result, 'public'));
  return [...records.values()].sort((a, b) => compare(a.route, b.route));
}

function assembleParts(
  plan: PrerenderPlan,
  shards: string,
  publicDir: string,
  client: string
) {
  const owners = new Map(plan.routes.map(({ path, owner }) => [path, owner]));
  const records = new Map<string, PrerenderFile>();
  const paths = new Map<string, string>();
  for (const { directory, part } of verifyShardSet(plan, shards)) {
    const index = part.part;
    if (part.clientAssets !== client)
      throw new Error(`Shard ${index} has different client assets.`);
    const found = new Set<string>();
    for (const record of part.routes) {
      const owner = owners.get(payloadPage(record.route) ?? record.route);
      if (owner !== index && (owner || !generatedAsset(record.route)))
        throw new Error(`Unexpected route in shard ${index}: ${record.route}`);
      if (found.has(record.route))
        throw new Error(`Duplicate route in shard ${index}: ${record.route}`);
      found.add(record.route);
      const src = join(directory, 'public', record.fileName);
      if (
        !lstatSync(src, { throwIfNoEntry: false })?.isFile() ||
        hashBytes(readFileSync(src)) !== record.hash
      )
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
      copyOutput(src, join(publicDir, record.fileName));
    }
    const supplied = new Set(publicFiles(join(directory, 'public')));
    for (const { fileName } of part.routes) supplied.delete(fileName);
    if (supplied.size)
      throw new Error(`Unrecorded shard output: ${[...supplied].join(', ')}`);
  }
  const missing = [...owners.keys()].filter((route) => !records.has(route));
  if (missing.length)
    throw new Error(`Incomplete prerender, missing ${missing.join(', ')}`);
  validatePayloads(records, publicDir);
  return [...records.values()].sort((a, b) => compare(a.route, b.route));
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
  publicDir: string
) {
  for (const { route, fileName, contentType } of records.values()) {
    if (!contentType.includes('html')) continue;
    const html = readFileSync(join(publicDir, fileName), 'utf8');
    if (
      /(?:href|data-src)="[^"?]+\/_payload\.(?:json|js)(?:[?"])/.test(html) &&
      !records.has(`${route === '/' ? '' : route}/_payload.json`) &&
      !records.has(`${route === '/' ? '' : route}/_payload.js`)
    )
      throw new Error(`Missing Nuxt payload for ${route}`);
  }
}

function registrationPlugin(receipt: string) {
  return `
import { writeFileSync } from 'node:fs';

export default function (nitro) {
  const routes = new Set();
  nitro.hooks.hook('afterResponse', (event) => {
    const header = event.node.res.getHeader('x-nitro-prerender');
    const type = String(event.node.res.getHeader('content-type'));
    if (!header || !type.includes('html') || event.node.res.statusCode !== 200) return;
    for (const route of String(header).split(',')) routes.add(route.trim());
  });
  nitro.hooks.hook('close', () => {
    writeFileSync(${JSON.stringify(receipt)}, JSON.stringify([...routes]));
  });
}`;
}

function checkDiscoveredRoutes(
  plan: PrerenderPlan,
  records: PrerenderFile[],
  receipt: string,
  eligible: (path: string) => boolean,
  missing: Set<string>,
  unavailable: ReadonlySet<string>
) {
  const written = new Set(records.map(({ route }) => route));
  const planned = new Set(plan.routes.map(({ path }) => path));
  const registered = JSON.parse(readFileSync(receipt, 'utf8')) as string[];
  for (const encoded of registered) {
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
