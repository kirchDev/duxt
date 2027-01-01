import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Nuxt } from '@nuxt/schema';
import { duxtRedirectTables, localeSegments } from './redirects';

const virtual = '#duxt/worker-redirects';
/** How Nuxt reads a path before it looks up the route rules of a request. */
const matching = '#internal/nuxt/route-rules.mjs';
/** Nuxt's Nitro plugin that puts those rules on the request. */
const matcher = /[\\/]runtime[\\/]plugins[\\/]route-rules(?:\.\w+)?$/;

type RouteRules = Record<string, unknown>;

export interface WorkerRedirects {
  /** Target by path, as Nuxt spells the path of a request. */
  redirects: Record<string, string>;
  /** Whether `<path>/_payload.json` has the same redirect. */
  payload: boolean;
}

/**
 * A Worker keeps its redirects in one table instead of the runtime config.
 *
 * Every `redirectFrom` is a route rule in each version and language, 40,005 on
 * duxt.app as of 0.32.0, and since 4.7 Nuxt adds a second one for the payload
 * of each. The runtime config carries them all, so that a Worker
 *
 * - clones them and derives an environment variable name for every key, once
 *   for the isolate and again for each request;
 * - builds a matcher from them for Nitro, one for Nitro's cache rules, one for
 *   Nuxt and one for each module that reads route rules.
 *
 * Run locally, the Worker of duxt.app 0.32.0 took 6 to 7 s for its first answer
 * and about 2 s for every later one, the health check included, and answered
 * twice only with a V8 heap of 149 MB or more. With the table it is 0.5 s, about
 * 10 ms and 88 MB. An isolate on Cloudflare may use 128 MB in all.
 *
 * Only what the layer wrote and the table can answer exactly leaves the
 * config: a permanent redirect from one plain path and nothing else on the
 * rule. A site's own rules stay where its server code may look for them. The
 * rules the build, the presets and the modules read are untouched, and without
 * Nuxt's matcher, which the table has to agree with, all of them stay.
 */
export default function duxtWorkerRedirects(_options: unknown, nuxt: Nuxt) {
  const types = 'types/duxt-worker-redirects.d.ts';
  nuxt.options.build.templates.push({
    filename: types,
    write: true,
    getContents: () =>
      `declare module '${virtual}' { export const redirects: Record<string, string>; export const payload: boolean; export const locales: string[]; export function normalizeRouteRulePath(path: string): string; export function matchAllRouteRules<T>(match: (path: string) => T[], path: string): T[]; }\n`
  });
  nuxt.hook('prepare:types', ({ references }) => {
    references.push({ path: join(nuxt.options.buildDir, types) });
  });

  nuxt.hook('nitro:init', (nitro) => {
    const { options } = nitro;
    const position = options.plugins.findIndex((path) => matcher.test(path));
    if (
      options.preset !== 'cloudflare-module' ||
      options.dev ||
      options.static ||
      position === -1 ||
      !options.virtual[matching]
    )
      return;

    let table: WorkerRedirects = { redirects: {}, payload: false };
    options.virtual[virtual] = () =>
      [
        `export { matchAllRouteRules, normalizeRouteRulePath } from '${matching}';`,
        // Text costs a parser next to nothing, an object literal this size
        // does.
        `export const redirects = JSON.parse(${JSON.stringify(JSON.stringify(table.redirects))});`,
        `export const payload = ${table.payload};`,
        `export const locales = ${JSON.stringify(localeSegments(nuxt))};`
      ].join('\n');
    // Right behind Nuxt's, so that every later plugin sees the whole rule.
    options.plugins.splice(
      position + 1,
      0,
      fileURLToPath(
        new URL('./runtime/worker-redirects/plugin.ts', import.meta.url)
      )
    );
    nitro.hooks.hook('rollup:before', (_nitro, config) => {
      (config.plugins as unknown[]).push({
        name: 'duxt:worker-redirects',
        // Nuxt writes the rules into the runtime config in its `buildStart`.
        buildStart: {
          order: 'post',
          handler() {
            const runtime = options.runtimeConfig.nitro as {
              routeRules?: RouteRules;
            };
            const own = duxtRedirectTables(nuxt);
            const taken = takeRedirects(
              runtime.routeRules ?? {},
              new Set([...own.redirects, ...Object.keys(own.sectionTargets)]),
              !nuxt.options.router.options.sensitive
            );
            runtime.routeRules = taken.routeRules;
            table = taken;
          }
        }
      });
    });
  });
}

/** One or more segments of unreserved characters, none of them a dot segment. */
const plain = /^(?:\/(?!\.{1,2}(?:\/|$))[\w.~-]+)+$/;
const payloadSuffix = '/_payload.json';

/**
 * Split route rules into the redirects a table can answer and the rest.
 *
 * `own` has the paths whose rule the layer wrote, and `fold` is whether Nuxt
 * ignores the case of a path. Two rules that it reads as one path stay, because
 * which of them wins is Nuxt's to say.
 */
export function takeRedirects(
  routeRules: RouteRules,
  own: ReadonlySet<string>,
  fold: boolean
): WorkerRedirects & { routeRules: RouteRules } {
  const spell = (path: string) => {
    // Resolves dot segments, in any spelling, as Nuxt does.
    let spelled = new URL(`http://localhost${path}`).pathname;
    try {
      spelled = decodeURI(spelled);
    } catch {
      /* Nuxt keeps a malformed escape as written. */
    }
    spelled = spelled.replace(/\/$/, '');
    return fold ? spelled.toLowerCase() : spelled;
  };
  const spellings = new Map<string, number>();
  for (const path of Object.keys(routeRules))
    spellings.set(spell(path), (spellings.get(spell(path)) ?? 0) + 1);

  const rest = { ...routeRules };
  const redirects: Record<string, string> = {};
  const taken: string[] = [];
  for (const path of own) {
    const to = redirectOf(routeRules[path]);
    if (
      to === undefined ||
      !plain.test(path) ||
      path.endsWith(payloadSuffix) ||
      spellings.get(spell(path)) !== 1
    )
      continue;
    redirects[spell(path)] = to;
    taken.push(path);
    delete rest[path];
  }
  const payload =
    taken.length > 0 &&
    taken.every((path) => {
      const twin = path + payloadSuffix;
      return (
        spellings.get(spell(twin)) === 1 &&
        redirectOf(routeRules[twin], true) === redirects[spell(path)]
      );
    });
  if (payload) for (const path of taken) delete rest[path + payloadSuffix];
  return { redirects, payload, routeRules: rest };
}

/** The target of a rule that only redirects permanently to one address. */
function redirectOf(rule: unknown, payload = false): string | undefined {
  // Nitro leaves the options it has read on a rule as `undefined`.
  const { redirect, ssr, ...other } = defined(rule);
  const { to, statusCode, ...more } = defined(redirect);
  return Object.keys({ ...other, ...more }).length === 0 &&
    ssr === (payload ? true : undefined) &&
    statusCode === 301 &&
    typeof to === 'string' &&
    !to.endsWith('/**')
    ? to
    : undefined;
}

const defined = (options: unknown): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(options ?? {}).filter(([, value]) => value !== undefined)
  );
