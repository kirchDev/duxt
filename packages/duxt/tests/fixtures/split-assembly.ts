import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { linkCheckerSkipInspections } from '../../build/config/link-checker';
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

export const { inspect } = (await import(
  new URL('./runtime/shared/inspect.js', pathToFileURL(checkerEntry)).href
)) as {
  inspect: (context: Record<string, unknown>) => {
    link: string;
    error: { name: string; message: string }[];
    warning: { name: string; message: string }[];
  };
};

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
 * Runs the assembly's own hook over a shard set, with the link checker's
 * `prerender:generate` hook behind it as the patch to the checker reads.
 */
export async function assemble(
  root: string,
  result: string,
  plan: PrerenderPlan,
  shards: string,
  cache?: string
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
  return { checked, written: nitro._prerenderedRoutes.map((r) => r.route) };
}

/**
 * The JSON report the checker writes after an assembly: its own inspection of
 * every link it was handed for a page, against the pages the build wrote. A
 * route the build did not write answers as a page the site does not serve.
 */
export function linkReport(
  { checked, written }: Awaited<ReturnType<typeof assemble>>,
  origin: string
) {
  const served = new Set(written);
  return [...checked]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([route, { payload }]) => ({
      route,
      reports: payload.links
        .map(({ link, role, textContent }) =>
          inspect({
            ids: payload.ids,
            pageIds: (path: string) => checked.get(path)?.payload.ids,
            role,
            fromPath: route,
            siteConfig: { url: origin },
            link,
            textContent,
            response: link.startsWith('#')
              ? null
              : served.has(decodeURI(link.split('#')[0]!))
                ? { status: 200, statusText: 'OK' }
                : { status: 404, statusText: 'Not Found' },
            skipInspections: linkCheckerSkipInspections
          })
        )
        .filter(({ error, warning }) => error.length || warning.length)
    }))
    .filter(({ reports }) => reports.length);
}
