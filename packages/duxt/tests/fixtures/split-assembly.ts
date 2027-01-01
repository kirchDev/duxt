import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseHtmlExtractSitemapMeta } from '@nuxtjs/sitemap/utils';
import {
  linkCheckerExcludeLinks,
  linkCheckerSkipInspections
} from '../../build/config/link-checker';
import { capturePart, setupSplitPrerender } from '../../build/prerender/build';
import {
  samplePageCache,
  takeCachedPages
} from '../../build/prerender/page-cache';
import {
  hashBytes,
  planId,
  type PrerenderFile,
  type PrerenderPlan
} from '../../build/prerender/plan';

const require = createRequire(import.meta.url);
const checkerEntry = require.resolve('nuxt-link-checker');
const checkerRequire = createRequire(checkerEntry);
const checkerFile = (path: string) =>
  new URL(path, pathToFileURL(checkerEntry)).href;
const htmlParser = await import(
  new URL('../../ultrahtml/dist/index.js', pathToFileURL(checkerEntry)).href
);

/** The installed checker, patch included: what the assembly really talks to. */
export const checkerSource = readFileSync(checkerEntry, 'utf8');

export type LinkPayload = {
  title: string;
  ids: string[];
  links: { role: string; link: string; textContent: string }[];
};

/** The installed checker's own reading of a page. */
export const extractPayload = new Function(
  'parse',
  'walkSync',
  'ELEMENT_NODE',
  `${checkerSource.slice(
    checkerSource.indexOf('async function extractPayload('),
    checkerSource.indexOf('function prerender(')
  )}; return extractPayload;`
)(htmlParser.parse, htmlParser.walkSync, htmlParser.ELEMENT_NODE) as (
  html: string
) => Promise<LinkPayload>;

export type SitemapEntry = { loc: string; [name: string]: unknown };
export type SitemapHook = (page: SitemapContext) => void;
type SitemapContext = {
  route: string;
  fileName?: string;
  contents?: string;
  duxtAnalysis?: Record<string, unknown>;
  _sitemap?: SitemapEntry;
};

const sitemapEntry = join(
  dirname(require.resolve('@nuxtjs/sitemap/utils')),
  'module.mjs'
);
const { defu } = (await import(
  pathToFileURL(createRequire(sitemapEntry).resolve('defu')).href
)) as { defu: (...values: object[]) => object };

/** The installed sitemap module's own hook, patch included. */
let sitemapParses = 0;
const sitemapSource = readFileSync(sitemapEntry, 'utf8');
const sitemapHook = sitemapSource.slice(
  sitemapSource.indexOf(
    'async (route) =>',
    sitemapSource.indexOf('nitro.hooks.hook("prerender:generate"')
  )
);
export const readSitemapEntry = new Function(
  'parseHtmlExtractSitemapMeta',
  'defu',
  'withSiteUrl',
  'options',
  `${/^const NuxtRedirectHtmlRegex = .*$/m.exec(sitemapSource)![0]}
  return ${sitemapHook.slice(0, sitemapHook.indexOf(');\n\t\tnitro.hooks.hook('))};`
)(
  (...input: Parameters<typeof parseHtmlExtractSitemapMeta>) => {
    sitemapParses += 1;
    return parseHtmlExtractSitemapMeta(...input);
  },
  defu,
  (path: string) => `https://docs.example${path}`,
  { discoverImages: true, discoverVideos: true, sitemaps: {} }
) as (page: SitemapContext) => Promise<void>;

type LinkReport = {
  link: string;
  error: { name: string; message: string }[];
  warning: { name: string; message: string }[];
};

export const { inspect } = (await import(
  checkerFile('./runtime/shared/inspect.js')
)) as { inspect: (context: Record<string, unknown>) => LinkReport };

const checkerScope = {
  resolve,
  existsSync,
  inspect,
  ...((await import(checkerFile('./runtime/shared/public-dir.js'))) as object),
  ...((await import(
    checkerFile('./runtime/shared/inspections/util.js')
  )) as object),
  withoutLeadingSlash: (
    (await import(pathToFileURL(checkerRequire.resolve('ufo')).href)) as {
      withoutLeadingSlash: (path: string) => string;
    }
  ).withoutLeadingSlash
};
const { createPrerenderFetch } = (await import(
  pathToFileURL(checkerRequire.resolve('nuxtseo-shared/prerender')).href
)) as {
  createPrerenderFetch: (
    renderer: object,
    nitroMajor: number
  ) => { fetch: unknown; close: () => Promise<void> };
};
const { createFilter } = (await import(
  pathToFileURL(checkerRequire.resolve('nuxtseo-shared/utils')).href
)) as {
  createFilter: (options: { exclude: string[] }) => (path: string) => boolean;
};

let builds = 0;

/**
 * The installed checker's own walk over the links of one page, with the
 * response lookup of one build behind it: the checker remembers every answer
 * until its process ends, and a build is one process.
 */
async function checkerOfOneBuild(linkMap: Record<string, LinkPayload>) {
  builds += 1;
  const crawl = (await import(
    `${checkerFile('./runtime/shared/crawl.js')}?build=${builds}`
  )) as {
    getLinkResponse: unknown;
    setLinkResponse: (route: string, response: Promise<object>) => void;
  };
  const source = [
    ['async function runParallel(', 'async function generateReports('],
    ['async function processRouteLinks(', 'function logSummary(']
  ].map(([from, to]) =>
    checkerSource.slice(
      checkerSource.indexOf(from!),
      checkerSource.indexOf(to!)
    )
  );
  const scope = {
    ...checkerScope,
    getLinkResponse: crawl.getLinkResponse,
    linkMap
  };
  return {
    setLinkResponse: crawl.setLinkResponse,
    processRouteLinks: new Function(
      ...Object.keys(scope),
      `${source.join('\n')}; return processRouteLinks;`
    )(...Object.values(scope)) as (
      route: string,
      payload: LinkPayload,
      context: Record<string, unknown>
    ) => Promise<LinkReport[]>
  };
}

export type SitePage = {
  path: string;
  html: string;
  group: string;
  input: string;
};

export const fileOf = (path: string) =>
  `${path === '/' ? '' : path.slice(1) + '/'}index.html`;

export function planOf(pages: SitePage[]): PrerenderPlan {
  return {
    version: 1,
    buildId: 'a'.repeat(64),
    inputsId: '9'.repeat(64),
    clientAssets: 'b'.repeat(64),
    preset: 'cloudflare-module',
    parts: 1,
    routes: pages.map(({ path, group, input }) => ({
      path,
      owner: 1,
      group,
      input
    }))
  };
}

function writePart(directory: string, plan: PrerenderPlan, routes: unknown) {
  writeFileSync(
    join(directory, 'part.json'),
    JSON.stringify({
      version: 1,
      plan: planId(plan),
      part: 1,
      clientAssets: plan.clientAssets,
      routes
    })
  );
}

/** One shard that rendered every page: a build without a page cache. */
export function renderEverything(
  shards: string,
  plan: PrerenderPlan,
  pages: SitePage[]
) {
  const part = join(shards, '1');
  const routes = pages.map(({ path, html }): PrerenderFile => {
    const fileName = fileOf(path);
    const file = join(part, 'public', fileName);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, html);
    return {
      route: path,
      fileName,
      hash: hashBytes(html),
      contentType: 'text/html',
      assets: []
    };
  });
  writePart(part, plan, routes);
}

/**
 * One shard of a build that found `cache`: it renders the pages it may not
 * reuse and the samples, and refers to the rest. `sampled` names the pages the
 * build is to compare, so a test decides which page is only reused.
 */
export function renderWithCache(
  root: string,
  shards: string,
  plan: PrerenderPlan,
  pages: SitePage[],
  cache: string,
  sampled: string[]
) {
  const wanted = JSON.stringify([...sampled].sort());
  let seed = 0;
  for (; ; seed++) {
    const trial = structuredClone(plan);
    samplePageCache(trial, cache, String(seed));
    const samples = trial.routes
      .filter(({ sample }) => sample)
      .map(({ path }) => path)
      .sort();
    if (JSON.stringify(samples) === wanted) break;
    if (seed > 1_000) throw new Error(`No seed samples ${wanted}`);
  }
  samplePageCache(plan, cache, String(seed));
  const cached = takeCachedPages(plan, 1, cache);
  const rendered = join(root, 'rendered');
  const fresh = pages.filter(({ path }) => !cached.reuse.has(path));
  for (const { path, html } of fresh) {
    const file = join(rendered, fileOf(path));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, html);
  }
  const part = join(shards, '1');
  const routes = capturePart(
    plan,
    1,
    fresh.map(({ path }) => ({
      route: path,
      fileName: `/${fileOf(path)}`,
      contentType: 'text/html',
      duxtLinks: []
    })),
    rendered,
    part,
    cached,
    cache
  );
  writePart(part, plan, routes);
  return {
    reused: [...cached.reuse.keys()],
    rendered: fresh.map((p) => p.path)
  };
}

export type Checked = { payload: LinkPayload; reused: boolean };

/**
 * Runs the assembly's own hook over a shard set, with the link checker's and
 * the sitemap's `prerender:generate` hooks behind it as their patches read. A
 * site may have hooks of its own around the sitemap's.
 */
export async function assemble(
  root: string,
  result: string,
  plan: PrerenderPlan,
  shards: string,
  cache?: string,
  site: Partial<Record<'before' | 'after', SitemapHook>> = {}
) {
  type Handler = (...args: never[]) => unknown;
  const nuxtHooks = new Map<string, Handler>();
  const nitroHooks = new Map<string, Handler[]>();
  const nitro = {
    options: { output: { publicDir: join(result, 'public') } },
    hooks: {
      afterEach() {},
      beforeEach() {},
      hook(name: string, handler: Handler) {
        nitroHooks.set(name, [...(nitroHooks.get(name) ?? []), handler]);
      },
      async callHook(name: string, ...args: never[]) {
        for (const handler of nitroHooks.get(name) ?? [])
          await handler(...args);
      }
    },
    _prerenderedRoutes: [] as { route: string }[],
    _prerenderMeta: {} as Record<string, unknown>
  };
  const previous = process.env.DUXT_PRERENDER_PAGE_CACHE;
  if (cache) process.env.DUXT_PRERENDER_PAGE_CACHE = cache;
  else delete process.env.DUXT_PRERENDER_PAGE_CACHE;
  try {
    setupSplitPrerender(
      {
        hook: (name: string, handler: Handler) => nuxtHooks.set(name, handler)
      } as unknown as Parameters<typeof setupSplitPrerender>[0],
      {
        operation: 'assemble',
        plan: join(root, 'plan'),
        shards,
        output: result
      },
      plan,
      result,
      root,
      new Error('assembly complete')
    );
  } finally {
    if (previous === undefined) delete process.env.DUXT_PRERENDER_PAGE_CACHE;
    else process.env.DUXT_PRERENDER_PAGE_CACHE = previous;
  }
  (nuxtHooks.get('nitro:init') as (nitro: unknown) => void)(nitro);

  const checked = new Map<string, Checked>();
  nitro.hooks.hook('prerender:generate', (async (context: {
    route: string;
    fileName?: string;
    contents?: string;
    duxtAnalysis?: { links?: LinkPayload };
  }) => {
    if (!context.contents || !context.fileName?.endsWith('.html')) return;
    const known = context.duxtAnalysis;
    const payload = known?.links ?? (await extractPayload(context.contents));
    checked.set(context.route, { payload, reused: Boolean(known?.links) });
    if (known) known.links = payload;
  }) as Handler);

  const sitemap = new Map<string, { entry: SitemapEntry; reused: boolean }>();
  nitro.hooks.hook('prerender:generate', (async (context: SitemapContext) => {
    site.before?.(context);
    const parses = sitemapParses;
    await readSitemapEntry(context);
    if (context._sitemap)
      sitemap.set(context.route, {
        entry: context._sitemap,
        reused: parses === sitemapParses
      });
    site.after?.(context);
  }) as Handler);

  let compiled: (() => Promise<void>) | undefined;
  for (const init of nitroHooks.get('prerender:init') ?? [])
    (init as (renderer: unknown) => void)({
      hooks: {
        hook: (_name: string, handler: () => Promise<void>) => {
          compiled = handler;
        }
      }
    });
  mkdirSync(result, { recursive: true });
  await compiled!();
  return {
    checked,
    sitemap,
    written: nitro._prerenderedRoutes.map((r) => r.route),
    root
  };
}

/**
 * The JSON report the checker writes after an assembly: its own walk over the
 * links it was handed for every page, each answered as the checker looks it
 * up. A page the build wrote answers as written; any other request reaches the
 * prerender app, which here serves nothing.
 */
export async function linkReport(
  { checked, written, root }: Awaited<ReturnType<typeof assemble>>,
  origin: string
) {
  const serverDir = join(root, 'prerender-app');
  mkdirSync(serverDir, { recursive: true });
  writeFileSync(
    join(serverDir, 'index.mjs'),
    `export const localFetch = () =>
      new Response(null, { status: 404, statusText: 'Not Found' });`
  );
  const client = createPrerenderFetch(
    { options: { builder: true, output: { serverDir } } },
    2
  );
  const linkMap = Object.fromEntries(
    [...checked].map(([route, { payload }]) => [route, payload])
  );
  const { setLinkResponse, processRouteLinks } =
    await checkerOfOneBuild(linkMap);
  for (const route of written)
    setLinkResponse(
      route,
      Promise.resolve({ status: 200, statusText: '', headers: {} })
    );
  const context = {
    urlFilter: createFilter({ exclude: linkCheckerExcludeLinks }),
    config: {
      fetchRemoteUrls: false,
      fetchTimeout: 1000,
      skipInspections: linkCheckerSkipInspections
    },
    nuxt: { options: { rootDir: root, dir: { public: 'public' } } },
    siteConfig: { url: origin },
    fetch: client.fetch,
    pageIds: (path: string) => linkMap[path]?.ids
  };
  try {
    const pages = [];
    for (const [route, payload] of Object.entries(linkMap).sort(([a], [b]) =>
      a.localeCompare(b)
    )) {
      const answered = await processRouteLinks(route, payload, context);
      // The checker logs a link it throws on and goes on without it.
      if (answered.length !== payload.links.length)
        throw new Error(`The checker left a link of ${route} unanswered.`);
      const reports = answered.filter(
        ({ error, warning }) => error.length || warning.length
      );
      if (reports.length) pages.push({ route, reports });
    }
    return pages;
  } finally {
    await client.close();
  }
}
