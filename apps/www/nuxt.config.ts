import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { defineNuxtConfig } from 'nuxt/config';
import { addTemplate, useNuxt } from 'nuxt/kit';
import { parseOpenApiDocument } from '@kirchdev/duxt-api-reference/openapi-parse';
import { assertShowcaseReady } from './showcase/entries.ts';
import { showcaseGallery } from './showcase/messages.ts';
import { fileURLToPath } from 'node:url';
import {
  beginSourceSnapshot,
  hasSourceSnapshot
} from '../../packages/duxt/build/prerender/source-snapshot';
import { readPlan } from '../../packages/duxt/build/prerender/plan';
import { restoreClient } from '../../packages/duxt/build/prerender/inputs';
import { setupPrerenderHighlight } from '../../packages/duxt/build/prerender/highlight';
import { publishFontLicenses } from '../../packages/duxt/build/config/theme';
import { enableWwwPageReuse } from './build/page-inputs';
import { refuseGitDirectory } from '../../scripts/git-dir-guard.ts';
import { claimNuxtProcess } from './scripts/nuxt-process-guard.ts';
import { prerenderConcurrency } from './scripts/prerender-bench.ts';
import {
  sampleWorkerDocs,
  setWorkerBuildId,
  prepareBuildSources,
  workerSourceTimestamp
} from './scripts/worker-build-id.ts';
import {
  duxtOgImageBuildCache,
  duxtOgImageFingerprint,
  duxtOgImageRendererVersions
} from '@kirchdev/duxt/og-image-cache';

/** This site's own directory — what every path below resolves against. */
const siteDir = fileURLToPath(new URL('.', import.meta.url));

/**
 * BEFORE the process claim, because this one is about the location rather than
 * about who holds it: a checkout under `.git/` builds an app whose server files
 * were never given their auto-imports, and the first thing anyone sees is
 * `defineMcpTool is not defined` out of the prerender chunk. Claiming the
 * artifacts of a build that cannot succeed only adds a lock to clean up.
 */
refuseGitDirectory(siteDir, process.argv.slice(2).join(' ') || 'Nuxt');

claimNuxtProcess(siteDir, process.argv.slice(2).join(' ') || 'Nuxt');

/**
 * The version this site documents, read rather than typed.
 *
 * The layer's own `package.json` in `packages/duxt` — the file release-please
 * bumps when it releases `@kirchdev/duxt`. Not the workspace root's, which is
 * private and carries no version at all.
 * A number written into `app.config.ts` would be a second copy of it, wrong
 * from the first release onwards, which is the mistake the layer default
 * `version: 'v0.0.0'` made for every site that extended it.
 *
 * It goes through `appConfig` here rather than `app.config.ts` because that
 * file is a RUNTIME module — it is compiled for the browser and cannot read a
 * file. `nuxt.config.ts` is build code, so it can. The generated template
 * merges `appConfig` BEHIND `app.config.ts`, so this stands only as long as no
 * human writes a `version` there, which is the right way round.
 *
 * The `v` is added here: `package.json` holds `0.0.0`, and every place duxt
 * shows a version prefixes it — `DuxtFooter` does the same.
 */
const version = (() => {
  try {
    const pkg = JSON.parse(
      readFileSync(
        new URL('../../packages/duxt/package.json', import.meta.url),
        'utf8'
      )
    ) as { version?: string };

    return pkg.version ? `v${pkg.version}` : undefined;
  } catch {
    // Absent rather than guessed: the badge and the hero pill both draw
    // nothing without it, which beats a number nobody can trace.
    return undefined;
  }
})();

/**
 * Is this build headed for Cloudflare Workers?
 *
 * Keyed off `NITRO_PRESET` rather than an invented variable of its own: nitro
 * already reads that one, so the switch that decides the output and the switch
 * that decides the config below cannot disagree.
 *
 * Everything it guards is a Workers fact, and every one of them would be wrong
 * locally — which is why `pnpm build:app`, the gate's SSR check, still builds
 * the ordinary Node server. `pnpm --filter www deploy` sets the variable.
 */
const cloudflare = (process.env.NITRO_PRESET ?? '').startsWith('cloudflare');

/**
 * PostHog on the deployed site, behind the consent banner.
 *
 * The deploy workflow passes the public `POSTHOG_PROJECT_TOKEN` repository
 * variable as `DUXT_POSTHOG_KEY`; a local build or dev server that sets it
 * gets the banner too. Without a key, the layer loads nothing and the banner
 * has no service to ask about, so CI and forks stay without it. `apps/demo`
 * uses the same project.
 */
const siteAnalytics = {
  key: process.env.DUXT_POSTHOG_KEY || undefined,
  region: 'eu',
  mode: 'consent'
} as const;
const determinismDir = cloudflare
  ? process.env.DUXT_DEPLOY_DETERMINISM_DIR
  : undefined;
const baselineDir = cloudflare
  ? process.env.DUXT_DEPLOY_BASELINE_PLAN
  : undefined;
const baseline = baselineDir && readPlan(join(baselineDir, 'plan.json'));
const clearBaseline = baselineDir && beginSourceSnapshot(baselineDir, false);
let workerBuildDate: string | undefined;
let workerCompilationStart: number;

/**
 * Which Content database adapter this build targets.
 *
 * Unset — every ordinary build, `pnpm build:app` included — leaves Content on
 * its own default, and this variable does not exist as far as the site is
 * concerned. It is set only by the adapter matrix
 * (`.github/workflows/adapters.yml`), which builds this same site against
 * `libsql` and `postgresql` and then probes the endpoints that read the
 * database at runtime. That is the whole mechanism behind the compatibility table in
 * `docs/08.operations/5.databases.md`: the table says "verified in CI" only for
 * the adapters this switch is exercised with.
 *
 * It deliberately does NOT cover `d1`, which is the `cloudflare` branch below
 * and is not something a Node build can be pointed at.
 */
const adapter = process.env.DUXT_CONTENT_ADAPTER;

/**
 * Routes to prerender instead of crawling the site, comma-separated.
 *
 * A STATIC BUILD IS THE ONLY PLACE SOME OF THIS CODE EXISTS. `@nuxt/image`
 * resolves its provider from the preset — `ipxStatic` when nitro is static,
 * `ipx` on a Node server, nothing at all on a Worker — so a claim about what a
 * generated site writes to disk can only be settled by generating one. That is
 * the gap this lever closes: `ProseImg` registers its zoom dialog's variants
 * with the prerender crawler, and nothing but a static `.output/public` can say
 * whether those files are actually there.
 *
 * It exists because the whole site is not a tractable thing to generate for one
 * question. `www` is seven locales over 38 collections, every page of which
 * renders an OG image through satori during the crawl — the run that produced
 * `prerender.concurrency: 8` below. Narrowing the crawl to the routes under
 * examination turns an hours-long build into a minute and changes nothing about
 * which code path runs.
 *
 * It narrows the crawl and does nothing else — which preset is built stays
 * `NITRO_PRESET`'s to say, so the same lever serves the static question above
 * and a Node build that wants one page rendered.
 *
 * A verification lever, not a deployment setting: the Cloudflare branch ignores
 * it, because a deploy must crawl the whole site.
 *
 *     NITRO_PRESET=static DUXT_PRERENDER_ROUTES=/getting-started/installation pnpm --filter www build
 */
const prerenderRoutes = (process.env.DUXT_PRERENDER_ROUTES ?? '')
  .split(',')
  .map((route) => route.trim())
  .filter(Boolean);

const devCi =
  !cloudflare &&
  process.env.GITHUB_ACTIONS === 'true' &&
  process.env.GITHUB_WORKFLOW === 'CI' &&
  process.env.DUXT_DOCS_RELEASES === 'few';

// Keep the English and German utility pages as artifacts. The other locales
// and the PHP edition pages exercise the same paths through live Node SSR.
const devCiPrerenderIgnore = [
  /^\/(?:en-US|es-ES|fr-FR|pt-PT|pt-BR)\/.*wanted(?:\/|$)/,
  /^\/php(?:$|\/(?!scheduled(?:\/|$)))/,
  '/_og/s/'
];

/**
 * The runtime database for a non-default adapter.
 *
 * `postgresql` and a remote `libsql` both need a URL, and both take it from the
 * environment rather than from a literal — a connection string is per-machine
 * and, for Turso, carries a token. A `libsql` URL that is missing falls back to
 * a local `file:` database, which is the form that needs no server and is what
 * makes the libsql leg of the matrix runnable on a bare runner.
 */
const adapterDatabase = () => {
  if (adapter === 'postgresql' || adapter === 'postgres') {
    const url = process.env.DUXT_CONTENT_DATABASE_URL;

    if (!url) {
      throw new Error(
        'DUXT_CONTENT_ADAPTER=postgresql needs DUXT_CONTENT_DATABASE_URL — ' +
          'PostgreSQL has no local-file form to fall back to.'
      );
    }

    return { type: 'postgresql' as const, url };
  }

  if (adapter === 'libsql') {
    /**
     * AN ABSOLUTE PATH, AND IT HAS TO BE.
     *
     * A `file:` URL is opened relative to the SERVER's working directory, not
     * to the build's, and libsql creates the database but not the directory
     * above it. `file:.data/content/libsql.db` therefore looked right and died
     * with `Unable to open connection … : 14` (SQLITE_CANTOPEN) the moment the
     * server was started from anywhere but `apps/www/`. The temp directory is the
     * one place guaranteed to exist and be writable on both.
     */
    return {
      type: 'libsql' as const,
      url:
        process.env.DUXT_CONTENT_DATABASE_URL ||
        `file:${join(tmpdir(), 'duxt-content-libsql.db')}`,
      ...(process.env.DUXT_CONTENT_DATABASE_TOKEN
        ? { authToken: process.env.DUXT_CONTENT_DATABASE_TOKEN }
        : {})
    };
  }

  throw new Error(
    `DUXT_CONTENT_ADAPTER=${adapter} is not one of libsql, postgresql.`
  );
};

/**
 * OG images are rendered at build time and never at runtime.
 *
 * `@resvg/resvg-js` is a native Node binding — it cannot run on workerd at
 * all. `zeroRuntime` strips the renderer out of the bundle entirely and leaves
 * the images the prerender pass already wrote, which is the honest shape for
 * this site: every OG image here is a function of a page, and every page is
 * prerendered below.
 *
 * The render budget is the other half of the timeout problem the prerender
 * concurrency comment describes. 15 seconds is a sensible ceiling for one image
 * rendered on demand; it is the wrong one for hundreds rendered at once on a CI
 * runner with two cores, where the budget is spent waiting for a core rather
 * than rendering. Nothing is served from this path at runtime, so a slow render
 * costs build time and nobody's request. The node build has the same budget: it
 * is the checks' build, prerenders the same site, and its first image waited 33
 * to 49 seconds once there were sixteen releases to load.
 */
const ogImage = cloudflare
  ? { zeroRuntime: true, security: { renderTimeout: 60_000 } }
  : { security: { renderTimeout: 60_000 } };

/**
 * WHERE THE RENDERED IMAGES SURVIVE A BUILD.
 *
 * One deploy rendered 1,053 of them and spent 158 seconds in the prerender
 * pass doing it, almost all of it redrawing images no page had changed.
 * nuxt-og-image can keep them — it keys each one by the page's own options, the
 * template's source and its own version — and does nothing with that until a
 * directory is named and that directory outlives the runner.
 *
 * NOT INSIDE THE CLOUDFLARE BRANCH, though only that build renders anything.
 * The switch above is about where the site is going; this is about not doing
 * work twice, which is as true of a local `build:cf` as it is of the deploy.
 *
 * The call also EMPTIES the directory when the inputs its key cannot see have
 * moved — the fonts, the renderer options, the renderer packages themselves.
 * That is the half that makes the cache safe rather than merely fast.
 */
const ogImageCache = duxtOgImageBuildCache({
  rootDir: siteDir,
  ...(determinismDir
    ? { dir: relative(siteDir, join(determinismDir, 'og-cache')) }
    : {}),
  fingerprint: duxtOgImageFingerprint({
    options: ogImage,
    dependencies: duxtOgImageRendererVersions(siteDir)
  })
});

// Consumes the layer exactly as a downstream repo does. Modules, the Content
// driver and the theme all arrive with the extend.
const ROUTE_LOCALES = [
  '',
  '/en-US',
  '/de-DE',
  '/es-ES',
  '/fr-FR',
  '/pt-PT',
  '/pt-BR'
];

const determinismRoutes = determinismDir
  ? new Set([
      ...ROUTE_LOCALES.flatMap((locale) =>
        ['', '/showcase', '/main'].map((path) => locale + path || '/')
      ),
      '/0.15.x/discovery/ai',
      '/0.12.x/reference/devtools',
      '/0.12.x/reference/components/controls/duxt-locale',
      '/de-DE/0.5.x',
      '/main/writing/pages',
      '/de-DE/main/writing/pages',
      '/getting-started/installation',
      '/getting-started',
      '/sitemap_index.xml'
    ])
  : undefined;

function outsideDeterminismRoutes(path: string) {
  const page = path.replace(/\/_payload\.json$/, '') || '/';
  return (
    !determinismRoutes?.has(page) &&
    !/^\/(?:_og\/s\/|__sitemap__\/(?!nuxt-content-urls\.json$)|__nuxt_content\/)/.test(
      path
    )
  );
}

// The retired Guides section started with the multi-repository guide.
const retiredGuideRoutes = Object.fromEntries(
  ROUTE_LOCALES.map((locale) => [
    `${locale}/guides`,
    {
      redirect: { to: `${locale}/sources/sources`, statusCode: 301 },
      ...(cloudflare ? { prerender: false } : {})
    }
  ])
);

assertShowcaseReady();

export default defineNuxtConfig({
  // A production build beside a prepared `.nuxt` moves its build directory
  // into `node_modules/.cache`. Pin the directory for Workers and for the
  // offline gate, whose dependency mount is read-only.
  ...(cloudflare || process.env.DUXT_OFFLINE === '1'
    ? { buildDir: '.nuxt' }
    : {}),
  ...(process.env.DUXT_OFFLINE === '1' || baseline
    ? {
        experimental: {
          ...(process.env.DUXT_OFFLINE === '1'
            ? { chromeDevtoolsProjectSettings: false }
            : {}),
          ...(baseline ? { buildCache: false } : {})
        }
      }
    : {}),
  linkChecker: {
    // What the deploy holds against `link-baseline.jsonl`. Kept out of
    // `.output`, which is published as it stands.
    report: { json: true, storage: '.cache/link-checker' },
    ...(determinismDir ? { runOnBuild: false } : {})
  },

  // By name, not by path: this is what a consumer writes, so the package's
  // exports map and files allowlist are exercised by the development site.
  extends: [
    '@kirchdev/duxt',
    '@kirchdev/duxt-gallery',
    '@kirchdev/duxt-wiki',
    '@kirchdev/duxt-api-reference',
    // Optional layers stay outside layers/: Nuxt discovers that directory
    // automatically, including entries omitted from extends. Both Content's
    // loader and the runtime app config read only this selected source layer.
    ...(cloudflare
      ? [
          './site-layers/site-content',
          '@kirchdev/duxt-posthog',
          '@kirchdev/duxt-consent'
        ]
      : [
          './site-layers/check-content',
          './fixtures/wiki-fixture',
          './fixtures/build-extension',
          '@kirchdev/duxt-posthog',
          '@kirchdev/duxt-consent'
        ]),
    ...(process.env.DUXT_SEARCH_PROVIDER === 'typesense'
      ? ['@kirchdev/duxt-typesense']
      : process.env.DUXT_SEARCH_PROVIDER === 'meilisearch'
        ? ['@kirchdev/duxt-meilisearch']
        : [])
  ],
  ...(process.env.DUXT_SEARCH_PROVIDER === 'typesense'
    ? {
        duxtTypesense: {
          endpoint: process.env.TYPESENSE_ENDPOINT,
          collection: process.env.TYPESENSE_COLLECTION ?? 'duxt_docs',
          searchKey: process.env.TYPESENSE_SEARCH_KEY,
          adminKey: process.env.TYPESENSE_ADMIN_KEY
        }
      }
    : {}),
  ...(process.env.DUXT_SEARCH_PROVIDER === 'meilisearch'
    ? {
        duxtMeilisearch: {
          host: process.env.MEILISEARCH_HOST,
          index: process.env.MEILISEARCH_INDEX ?? 'duxt_docs',
          searchKey: process.env.MEILISEARCH_SEARCH_KEY,
          syncKey: process.env.MEILISEARCH_SYNC_KEY,
          taskKey: process.env.MEILISEARCH_TASK_KEY,
          sync: {
            enabled: process.env.MEILISEARCH_SYNC_ENABLED === 'true',
            deployment:
              process.env.DUXT_DEPLOYMENT === 'production'
                ? 'production'
                : 'preview'
          }
        }
      }
    : {}),
  compatibilityDate: '2026-09-02',

  appConfig: {
    duxt: {
      version,
      ...(siteAnalytics.key ? { posthog: siteAnalytics } : {})
    },
    gallery: showcaseGallery
  },
  ...(devCi ? { sourcemap: { client: false, server: false } } : {}),

  /**
   * The origin, stated once.
   *
   * `i18n.baseUrl` is the one place a Nuxt site already has to name its domain,
   * and the layer's own module reads it to fill in `site.url` — which is what
   * the sitemap, the canonical links, robots.txt and the absolute OG image URLs
   * are all built from. Without it the sitemap does not degrade: it fails the
   * prerender outright with "You must provide a site URL".
   */
  i18n: { baseUrl: 'https://duxt.app' },
  ...(cloudflare
    ? {
        sitemap: { credits: false },
        plugins: [join(siteDir, 'build/prerender-payload.server.ts')]
      }
    : {}),

  /**
   * THE SAME ORIGIN AGAIN, AND IT IS NOT A DUPLICATE. `@nuxtjs/i18n` copies its
   * `baseUrl` into this key with `defu`, which keeps whatever is already there
   * — and something in the SEO chain seeds it first, so the module option
   * above never reaches the runtime. What the runtime then has is an empty
   * string, which falls back to the request's own origin, and every page
   * rendered at build time is rendered against `localhost:3000`: nuxt-site-config
   * pushes that over the site url, and the prerendered HTML ships
   * `<link rel="canonical" href="http://localhost:3000">`.
   *
   * A site that is served rather than prerendered never shows this — the
   * fallback resolves to the real host — which is exactly why it survived
   * until the first prerendered build.
   */
  runtimeConfig: { public: { i18n: { baseUrl: 'https://duxt.app' } } },

  // Appended to the layer's own entry, never replacing it: Nuxt concatenates
  // `css` with the extending app's last, which is exactly the order these
  // overrides need — same specificity, later wins.
  css: ['~/assets/css/brand.css'],

  // The page `/create` frames imports both fonts itself.
  modules: [(_, nuxt) => publishFontLicenses(nuxt, ['inter', 'geist'])],

  // The site favicon follows the browser colour scheme.
  app: {
    head: {
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }]
    }
  },

  /**
   * PRERENDER EVERYTHING THAT CAN BE PRERENDERED.
   *
   * The point of this deployment: a page rendered at build time is written to
   * `.output/public` and served by the assets binding, so the Worker is never
   * invoked for it — static delivery out of an SSR build.
   *
   * WHICH ROUTES END UP ON WHICH SIDE IS STATED ONCE, IN
   * `scripts/check-routes.ts`, AND NOT RESTATED HERE. Two lists of "the dynamic
   * routes" lived in this file and in `wrangler.jsonc`, they named different
   * sets, and between them `llms-full.txt` and `rss.xml` went unaccounted for.
   * The table there answers asset-or-Worker, D1-or-not and the fallback for
   * each route, and `pnpm check:routes` proves it against the artifact this
   * build produces.
   *
   * The short of it: documentation pages are files, and `llms.txt`,
   * `llms-full.txt`, `rss.xml`, every `…/page.md`, `/mcp` and
   * the legacy demo redirects are handled on request, as are `robots.txt`, `/mcp/deeplink`,
   * `/mcp/badge.svg` and the sitemap's `nuxt-content-urls.json`. A page nobody
   * links to is served by the Worker and is still correct — just slower, and
   * that is the right failure.
   *
   * That is a summary and not a list to count: the table classifies every
   * handler the build registers, and a new one with no row there fails the
   * check rather than quietly joining this sentence.
   */
  routeRules: {
    ...retiredGuideRoutes,
    '/api/landing/echo': { prerender: false },
    ...Object.fromEntries(
      ROUTE_LOCALES.flatMap((locale) =>
        ['/demo', '/demo/**', '/tf', '/tf/**'].map((path) => [
          `${locale}${path}`,
          { prerender: false }
        ])
      )
    ),
    ...(cloudflare
      ? {
          '/**': { prerender: true }
        }
      : {})
  },

  hooks: {
    'modules:before'() {
      addTemplate({
        filename: 'duxt-landing-echo.ts',
        write: true,
        getContents() {
          const spec = parseOpenApiDocument(
            readFileSync(
              new URL('../demo/content/v3.yaml', import.meta.url),
              'utf8'
            )
          );
          const operation = spec.tags
            ?.flatMap((tag) => tag.operations ?? [])
            .find(({ operationId }) => operationId === 'echoConsignment');
          if (!operation)
            throw new Error('The landing echo operation is missing');

          return `import type { DuxtOpenApiOperation, DuxtOpenApiSecurityScheme } from '@kirchdev/duxt-api-reference/openapi-model';
export default ${JSON.stringify({
            operation,
            securitySchemes:
              spec.securitySchemes?.filter(({ key }) => key === 'bearer') ?? []
          })} satisfies { operation: DuxtOpenApiOperation; securitySchemes: DuxtOpenApiSecurityScheme[] };
`;
        }
      });
      const nuxt = useNuxt();
      if (nuxt.options.dev || nuxt.options._prepare) return;
      if (cloudflare) {
        if (!baseline && hasSourceSnapshot()) enableWwwPageReuse(nuxt);
        if (clearBaseline) nuxt.hook('close', clearBaseline);
        // `duxt prerender` sets this up itself, and a second call would
        // rename the parse database again.
        if (baseline || !hasSourceSnapshot()) setupPrerenderHighlight(nuxt);
        process.env.DUXT_DEPLOY_SITEMAP_TIMESTAMP = new Date(
          workerSourceTimestamp(join(siteDir, '../..')) * 1000
        ).toISOString();
      }
      nuxt.hooks.beforeEach(({ name }) => {
        if (name !== 'modules:done') return;
        if (determinismRoutes) sampleWorkerDocs(nuxt, determinismRoutes);
        const sourceTime = prepareBuildSources(nuxt);
        // Register after Content so failed preparations retain their error.
        nuxt.hooks.hookOnce('modules:done', () => {
          console.log(`Remote Content source preparation: ${sourceTime()}ms`);
          if (!cloudflare) return;
          workerBuildDate = setWorkerBuildId(
            nuxt,
            baseline
              ? baseline.buildId
              : hasSourceSnapshot()
                ? false
                : undefined
          );
        });
      });
    },
    'nitro:build:before'(nitro) {
      if (nitro.options.preset !== 'cloudflare-module') return;
      if (baseline && baselineDir)
        restoreClient(useNuxt(), baselineDir, baseline.clientAssets);
      const dir = join(nitro.options.buildDir, 'dist/server');
      const assetName =
        /^(?:import\.meta\.ROLLDOWN_FILE_URL_|preview_default(?:\$\d+)?$)/;
      for (const path of readdirSync(dir, {
        recursive: true,
        encoding: 'utf8'
      })) {
        if (!/\.map(?:\.json)?$/.test(path)) continue;
        const file = join(dir, path);
        const map = JSON.parse(readFileSync(file, 'utf8')) as {
          names?: string[];
        };
        // Rolldown assigns these asset references in module completion order.
        if (!map.names?.some((name) => assetName.test(name))) continue;
        map.names = map.names.map((name) =>
          assetName.test(name) ? 'asset' : name
        );
        writeFileSync(file, JSON.stringify(map));
      }
    },
    'nitro:build:public-assets'(nitro) {
      if (nitro.options.preset !== 'cloudflare-module' || !workerBuildDate)
        return;
      const { alias, output } = nitro.options;
      if (!baseline && hasSourceSnapshot()) {
        writeFileSync(
          join(output.publicDir, '_headers'),
          ['/_payload.json', '/*/_payload.json']
            .map((path) => `${path}\n  Cache-Control: no-store\n`)
            .join('\n')
        );
      }
      const manifest = alias['#app-manifest']!;
      const latest = join(dirname(manifest), '../latest.json');
      const published = join(output.publicDir, '_nuxt/builds');
      for (const path of [
        manifest,
        latest,
        join(published, 'meta', basename(manifest)),
        join(published, 'latest.json')
      ]) {
        const data = JSON.parse(readFileSync(path, 'utf8'));
        data.timestamp = Date.parse(workerBuildDate);
        writeFileSync(path, JSON.stringify(data));
      }
      workerCompilationStart = performance.now();
    },
    'nitro:init'(nitro) {
      if (nitro.options.preset === 'cloudflare-module') {
        if (determinismRoutes) {
          const sources = useNuxt().options.appConfig.duxt?.resolvedSources as
            | readonly {
                version?: string;
                prefix: string;
                isDefaultLocale: boolean;
              }[]
            | undefined;
          if (!sources?.length)
            throw new Error('The deployment check needs the resolved editions');
          const sampleHomes = new Set([
            ...ROUTE_LOCALES.map((locale) => locale || '/'),
            ...sources
              .filter(
                ({ version, isDefaultLocale }) => version && isDefaultLocale
              )
              .map(({ prefix }) => prefix || '/')
          ]);
          nitro.hooks.hook('prerender:routes', (routes) => {
            for (const route of sampleHomes) {
              determinismRoutes.add(route);
              routes.add(route);
            }
          });
          nitro.hooks.hook('prerender:done', ({ prerenderedRoutes }) => {
            const rendered = new Set(
              prerenderedRoutes.map(({ route }) => route)
            );
            const missing = [...sampleHomes].filter(
              (route) => !rendered.has(route)
            );
            if (missing.length)
              throw new Error(
                `Missing determinism sample pages: ${missing.join(', ')}`
              );
          });
        }
        // The build's Node renderer can load the same pinned icon sets as the
        // client. Keep network timeouts out of prerendered HTML and payloads.
        const iconBundle = nitro.options.alias['#nuxt-icon-server-bundle'];
        if (iconBundle) {
          nitro.hooks.hook('prerender:config', (config) => {
            const localCollections = [
              'flag',
              'lucide',
              'simple-icons',
              'vscode-icons'
            ];
            const loaders = localCollections.map(
              (name) =>
                `${JSON.stringify(name)}: () => import('@iconify-json/${name}/icons.json', { with: { type: 'json' } }).then(m => m.default)`
            );
            config.virtual = {
              ...config.virtual,
              '#nuxt-icon-server-bundle': `
                import { collections as remote } from ${JSON.stringify(iconBundle)};
                export const collections = { ...remote, ${loaders.join(', ')} };
              `
            };
          });
        }
        if (process.env.DUXT_DEPLOY_UNSTAGED !== '1') {
          Object.assign(nitro, {
            [Symbol.for('duxt.stageWorkerTransforms')]: true
          });
        }
        if (workerBuildDate) {
          Object.assign(nitro, {
            [Symbol.for('duxt.workerBuildDate')]: workerBuildDate
          });
        }
        nitro.hooks.hook('prerender:done', ({ prerenderedRoutes }) => {
          prerenderedRoutes.sort((left, right) =>
            left.route.localeCompare(right.route)
          );
        });
        nitro.hooks.hook('compiled', ({ options }) => {
          if (!workerBuildDate) return;
          const path = join(options.output.dir, 'nitro.json');
          const data = JSON.parse(readFileSync(path, 'utf8'));
          data.date = workerBuildDate;
          writeFileSync(path, JSON.stringify(data, null, 2));
          if (workerCompilationStart)
            console.log(
              `Final Worker compilation: ${Math.round(performance.now() - workerCompilationStart)}ms`
            );
        });
      }
      if (!nitro.options.static) return;
      nitro.hooks.hook('prerender:routes', (routes) => {
        for (const [from, { redirect }] of Object.entries(retiredGuideRoutes)) {
          routes.add(from);
          routes.add(redirect.to);
        }
      });
    }
  },

  /**
   * The route rule above only says a page MAY be prerendered — it seeds
   * nothing. Without a starting point Nitro rendered exactly the 17 Content SQL
   * dumps it always writes and not one page, which looks like a working build
   * and is a fully dynamic site.
   *
   * So the crawler is turned on and pointed at `/`. The sitemap root is also
   * named: Sitemap decides whether to generate its XML from these starting
   * routes before the crawl, and an XML link cannot start that generation.
   * The stylesheet stays dynamic because it reads the request's Referer.
   * What the crawler reaches is every
   * page in the sidebar — and ONLY pages. Nitro follows a discovered link only
   * when its extension is `""` or `.json`, so the `.md` twin beside each page,
   * the `llms.txt` the landing page's tabs and every page's head link, and the
   * feed are all skipped however prominently they are linked. That is not a defect to work around: each of
   * them is a function of the content rather than of the build, and the Worker
   * is where they belong. `scripts/check-routes.ts` is where that is written
   * down and checked.
   */
  nitro:
    !cloudflare && prerenderRoutes.length
      ? // The named routes and nothing else — see `DUXT_PRERENDER_ROUTES` above.
        { prerender: { crawlLinks: false, routes: prerenderRoutes } }
      : cloudflare
        ? {
            ...(determinismDir
              ? { output: { dir: join(determinismDir, 'output') } }
              : {}),
            prerender: {
              crawlLinks: true,
              routes: [
                '/',
                '/sitemap.xml',
                ...ROUTE_LOCALES.flatMap((locale) => [
                  `${locale}/showcase`,
                  `${locale}/create`
                ]),
                ...(determinismRoutes ?? [])
              ],
              // Nuxt queues the plain payload and also preloads it with `_b` in
              // HTML. Nitro fetches both but cannot write a query-string route.
              ignore: [
                /\/_payload\.json\?_b=/,
                ...(determinismRoutes ? [outsideDeterminismRoutes] : [])
              ],

              /*
               * A BROKEN LINK COSTS ONE PAGE, NOT THE DEPLOY.
               *
               * Nuxt's default is to exit the build on the first prerender error,
               * and crawling every link can discover historical broken links.
               * Nitro reports those errors and continues rendering the remaining pages.
               */
              failOnError: false,

              /*
               * NITRO'S DEFAULT IS FOUR PER CORE, AND THIS SITE CANNOT PAY IT.
               * Every page renders an OG image through satori during the crawl,
               * and at the default width hundreds of renders contend for one
               * process until they blow through the renderer's 15-second budget:
               * 335 pages came out of one build with `createImage timeout` and
               * therefore no image at all — silently, because a missing OG image
               * fails nothing.
               *
               * MEASURED, NOT ASSUMED, AND NOT YET FINISHED: eight brought that
               * build's 335 down to 140. It is the right direction and not the
               * whole fix, and the other lever is the renderer's budget below —
               * the combination has not been measured on a green build yet.
               *
               * THE NUMBER IS OVERRIDABLE SO THAT IT CAN BE MEASURED RATHER
               * THAN ARGUED OVER. `DUXT_PRERENDER_CONCURRENCY` is set by
               * `.github/workflows/prerender-bench.yml` and by nothing else:
               * every ordinary build, this repository's deploy included, leaves
               * it unset and prerenders at the default. The reader is
               * deliberately strict — a bad spelling that fell back to 8 would
               * build at 8 and be RECORDED as 12, which is worse than having no
               * benchmark at all.
               */
              concurrency: prerenderConcurrency(
                process.env.DUXT_PRERENDER_CONCURRENCY
              )
            }
          }
        : devCi
          ? {
              sourceMap: false,
              prerender: { crawlLinks: false, ignore: devCiPrerenderIgnore }
            }
          : {},

  /**
   * D1, because a Worker has no filesystem.
   *
   * Content keeps its pages in SQL; the layer's `experimental.sqliteConnector`
   * covers the local case and means nothing here. The build still produces the
   * same dump — this only decides where it is restored, and Content loads it
   * into D1 on the first request after a deploy.
   */
  content: cloudflare
    ? { database: { type: 'd1', bindingName: 'DB' } }
    : adapter
      ? { database: adapterDatabase() }
      : {},

  /**
   * OG images are rendered at build time and never at runtime, and KEPT.
   *
   * `ogImage` above is what decides how they look; `buildCache` is what decides
   * whether a build has to render them again. The base carries a digest of
   * every rendering input nuxt-og-image's own cache key leaves out, so a font
   * or a renderer option that moves empties the directory rather than serving
   * a thousand images of the previous design — see `og-image-cache.ts`.
   */
  ogImage: { ...ogImage, buildCache: { base: ogImageCache.base } },

  /**
   * unhead's dev-only head validator, OFF for this site.
   *
   * Every warning it printed here came from nuxt-og-image, none from duxt: the
   * `twitter:card`, `twitter:image`, `twitter:image:src` and
   * `twitter:image:width/height` tags it writes beside `og:image`, which the
   * validator calls deprecated, and the numeric `tagPriority: 35` it gives
   * them. Dropping those tags would cost the large image card on X, and the
   * validator takes no per-rule options from here, so it is all or nothing.
   * It runs under `nuxi dev` only — a build never carries it.
   *
   * In `apps/www/` and not in the layer: a consumer that extends duxt keeps the
   * validator for its own head tags.
   */
  unhead: { vite: { validate: false } },

  // Dev over a public tunnel: the HMR client otherwise dials ws://localhost,
  // which a phone on the other side of the tunnel cannot reach — the page
  // loads and then never updates. Only when the variable is set, so a normal
  // `nuxt dev` is untouched.
  vite: process.env.DUXT_TUNNEL
    ? { server: { hmr: { protocol: 'wss', clientPort: 443 } } }
    : undefined
});
