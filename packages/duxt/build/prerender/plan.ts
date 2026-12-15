import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, posix } from 'node:path';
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
  clientAssets: digest,
  preset: z.string().min(1),
  parts: count,
  routes: z.array(z.object({ path: route, owner: count }))
});

const recordSchema = z.object({
  route,
  fileName: file,
  contentType: z.string(),
  hash: digest
});

const partSchema = z.object({
  version: z.literal(1),
  plan: digest,
  part: count,
  clientAssets: digest,
  routes: z.array(recordSchema)
});

export type PrerenderPlan = z.infer<typeof planSchema>;
export type PrerenderPart = z.infer<typeof partSchema>;
export type PrerenderFile = z.infer<typeof recordSchema>;

export function hashBytes(value: string | Buffer) {
  return createHash('sha256').update(value).digest('hex');
}

export const planId = (plan: PrerenderPlan) => hashBytes(JSON.stringify(plan));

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
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`, { flag: 'wx' });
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
