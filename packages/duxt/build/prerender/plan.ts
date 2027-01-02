import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, posix } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';

const digest = z.string().regex(/^[0-9a-f]{64}$/);
const count = z.number().int().positive();
const segments = (path: string) => path.split('/');

const file = z
  .string()
  .min(1)
  .refine(
    (path) =>
      !isAbsolute(path) &&
      !/[\\\0]/.test(path) &&
      segments(path).every(
        (segment) => segment && segment !== '.' && segment !== '..'
      )
  );
const route = z
  .string()
  .refine(
    (path) =>
      path.startsWith('/') &&
      !path.startsWith('//') &&
      !/[?#\\\0]/.test(path) &&
      segments(path).every((segment) => segment !== '.' && segment !== '..')
  );

const planSchema = z.object({
  version: z.literal(1),
  buildId: digest,
  inputsId: digest.optional(),
  clientAssets: digest,
  // The Mermaid diagrams next to the plan, where the inventory drew them.
  diagrams: digest.optional(),
  preset: z.string().min(1),
  parts: count,
  routes: z.array(
    z.object({
      path: route,
      owner: count,
      cost: count.optional(),
      group: z.string().optional(),
      input: digest.optional(),
      sample: z.boolean().optional(),
      sampleHash: digest.optional(),
      reuse: z.boolean().optional()
    })
  )
});

export const prerenderFileSchema = z.object({
  route,
  fileName: file,
  contentType: z.string(),
  hash: digest,
  renderMs: count.optional(),
  assets: z.array(route).optional(),
  cache: z.enum(['hit', 'sample']).optional(),
  // The shard left these bytes in the page cache instead of carrying them.
  origin: z.literal('cache').optional()
});

const partSchema = z.object({
  version: z.literal(1),
  plan: digest,
  part: count,
  clientAssets: digest,
  // What the Nuxt build before the first page took. It is the same work on every
  // shard, so it tells how fast the runner was that timed the routes below.
  buildMs: count.optional(),
  linkHashes: z.record(z.string(), digest).optional(),
  routes: z.array(prerenderFileSchema)
});

export type PrerenderPlan = z.infer<typeof planSchema>;
export type PrerenderPart = z.infer<typeof partSchema>;
export type PrerenderFile = z.infer<typeof prerenderFileSchema>;

export function hashBytes(value: string | Buffer) {
  return createHash('sha256').update(value).digest('hex');
}

export const planId = (plan: PrerenderPlan) => hashBytes(JSON.stringify(plan));

export const pathOrder = (a: string, b: string) => (a < b ? -1 : Number(a > b));

function estimatedCosts(
  paths: readonly string[],
  history: ReadonlyMap<string, number>
) {
  const measured = paths
    .map((path) => history.get(path))
    .filter((cost): cost is number => cost !== undefined)
    .sort((a, b) => a - b);
  const estimate = measured[Math.floor(measured.length / 2)];
  if (estimate !== undefined)
    return paths.map((path) => history.get(path) ?? estimate);
}

function partitionRoutes(
  paths: readonly string[],
  parts: number,
  costs?: readonly number[]
): PrerenderPlan['routes'] {
  if (!costs)
    return paths.map((path, index) => ({
      path,
      owner: 1 + Math.floor((index * parts) / paths.length)
    }));

  const total = costs.reduce((sum, cost) => sum + cost, 0);
  let spent = 0;
  return paths.map((path, index) => {
    const cost = costs[index]!;
    const owner = 1 + Math.floor(((spent + cost / 2) * parts) / total);
    spent += cost;
    return { path, owner, cost };
  });
}

const defaultMinutes = 10;
const defaultPages = 2_000;
/**
 * What a shard spends on a page it reuses, in milliseconds of its own time:
 * the page's share of restoring the page cache and of verifying its files.
 * Measured on duxt.app's warm deploys.
 */
const reusedPageMs = 3;

type ShardSizing = {
  parts: number | 'auto';
  minutesPerShard?: number;
  pagesPerShard?: number;
  maxParts?: number;
  pageKeys?: ReadonlyMap<string, string>;
};

export function planShards(
  paths: readonly string[],
  sizing: ShardSizing,
  history: ReadonlyMap<string, number>,
  reuse: ReadonlySet<string>,
  concurrency = 1
) {
  const fresh = paths.filter((path) => !reuse.has(path));
  const cached = paths.filter((path) => reuse.has(path));
  // Translations can share an image within a shard. Keep the inventory and
  // the order in which each shard renders it intact. Reused pages already
  // share their files through the page cache.
  const { pageKeys } = sizing;
  if (pageKeys && !cached.length)
    fresh.sort(
      (a, b) => pathOrder(pageKeys.get(a)!, pageKeys.get(b)!) || pathOrder(a, b)
    );
  const costs = fresh.length ? estimatedCosts(fresh, history) : [];
  const { minutesPerShard, pagesPerShard, maxParts = 24 } = sizing;
  const timeBased =
    costs && (minutesPerShard !== undefined || pagesPerShard === undefined);
  // Route costs add up across the renders that run at once. Reused pages are
  // handled one at a time, so their cost weighs once for each concurrent render.
  const restore = cached.length * reusedPageMs * concurrency;
  const wanted = timeBased
    ? (costs.reduce((sum, cost) => sum + cost, 0) + restore) /
      ((minutesPerShard ?? defaultMinutes) * 60_000)
    : (fresh.length + (restore * defaultPages) / (defaultMinutes * 60_000)) /
      (pagesPerShard ?? defaultPages);
  const parts =
    sizing.parts === 'auto'
      ? Math.max(1, Math.min(Math.ceil(wanted), maxParts, paths.length))
      : sizing.parts;
  const freshOwners = partitionRoutes(
    fresh,
    parts,
    timeBased || sizing.parts !== 'auto' ? costs : undefined
  );
  const owners = new Map(
    [...freshOwners, ...partitionRoutes(cached, parts)].map((route) => [
      route.path,
      route
    ])
  );
  return { parts, routes: paths.map((path) => owners.get(path)!) };
}

export function readRenderHistory(path: string, preset: string) {
  const history = new Map<string, number>();
  try {
    const report = readJson(
      path,
      z.object({
        preset: z.literal(preset),
        routes: z.array(z.tuple([route, count]))
      })
    );
    for (const [path, cost] of report.routes) history.set(path, cost);
  } catch {
    // Missing or incompatible measurements leave the count-based split available.
  }
  return history;
}

export function readPlan(path: string) {
  const plan = readJson(path, planSchema);
  const routes = new Set(plan.routes.map(({ path }) => path));
  if (
    routes.size !== plan.routes.length ||
    plan.routes.some(({ owner }) => owner > plan.parts)
  )
    throw new Error(`Invalid route ownership in ${path}`);
  return plan;
}

export const readPart = (path: string) => readJson(path, partSchema);

/** The producer renames a complete directory into place. A partial set is an error. */
export async function awaitShardSet(
  plan: PrerenderPlan,
  shards: string,
  seconds: number
) {
  const until = performance.now() + seconds * 1000;
  for (;;) {
    const directory = lstatSync(shards, { throwIfNoEntry: false });
    const remaining = until - performance.now();
    if (remaining <= 0)
      throw new Error(`Timed out waiting for the shard directory: ${shards}`);
    if (directory) break;
    await delay(Math.min(250, remaining));
  }
  verifyShardSet(plan, shards);
}

export function verifyShardSet(plan: PrerenderPlan, shards: string) {
  if (!lstatSync(shards, { throwIfNoEntry: false })?.isDirectory())
    throw new Error(`Missing shard directory: ${shards}`);
  if (readdirSync(shards).length !== plan.parts)
    throw new Error(`Expected ${plan.parts} shard directories in ${shards}.`);

  const expected = planId(plan);
  return Array.from({ length: plan.parts }, (_, offset) => {
    const index = offset + 1;
    const directory = join(shards, String(index));
    if (!lstatSync(directory, { throwIfNoEntry: false })?.isDirectory())
      throw new Error(`Missing shard ${index} in ${shards}`);
    const part = readPart(join(directory, 'part.json'));
    if (part.part !== index || part.plan !== expected)
      throw new Error(`Shard ${index} belongs to a different split build.`);
    return { directory, part };
  });
}

function readJson<T>(path: string, schema: z.ZodType<T>): T {
  try {
    return schema.parse(JSON.parse(readFileSync(path, 'utf8')));
  } catch (error) {
    throw new Error(
      `Cannot read split prerender data ${path}: ${(error as Error).message}`
    );
  }
}

export function writeJson(path: string, data: PrerenderPlan | PrerenderPart) {
  // These manifests cross runners and can hold tens of thousands of routes.
  writeFileSync(path, `${JSON.stringify(data)}\n`, { flag: 'wx' });
}

export function planRoute(path: string) {
  const clean = decodeURI(path).replace(/\/+$/, '') || '/';
  return route.parse(clean);
}

export function partFileName(path: string) {
  return file.parse(path.replace(/^\//, ''));
}

export function payloadPage(path: string) {
  return /^_payload\.(?:json|js)$/.test(posix.basename(path))
    ? posix.dirname(path)
    : undefined;
}
