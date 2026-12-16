import {
  copyFileSync,
  linkSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  writeFileSync
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { z } from 'zod';
import {
  hashBytes,
  payloadPage,
  prerenderFileSchema,
  type PrerenderFile,
  type PrerenderPlan
} from './plan.ts';

export const pageInputPolicy = Symbol.for('duxt.prerender.pageInputPolicy');
export const generatedAsset = (path: string) =>
  /^\/(?:_og\/(?:s|d)\/|_ipx\/|_i18n\/|__nuxt_island\/)/.test(path);

const manifestName = '.duxt-page-cache.json';
const digest = z.string().regex(/^[0-9a-f]{64}$/);
const receiptSchema = z.object({
  version: z.literal(1),
  buildId: digest,
  clientAssets: digest,
  entries: z.array(
    z.object({
      page: z.string(),
      input: digest,
      files: z.array(prerenderFileSchema)
    })
  )
});

type Receipt = z.infer<typeof receiptSchema>;
type Page = Receipt['entries'][number];

function readReceipt(root: string) {
  return receiptSchema.parse(
    JSON.parse(readFileSync(join(root, manifestName), 'utf8'))
  );
}

export function readPageCache(
  plan: PrerenderPlan,
  directory: string | undefined
) {
  if (!directory) return new Map<string, Page>();
  try {
    const cache = readReceipt(directory);
    if (
      cache.buildId === plan.buildId &&
      cache.clientAssets === plan.clientAssets
    )
      return new Map(cache.entries.map((entry) => [entry.page, entry]));
  } catch {
    // A previous generation is optional. Its absence cannot change the render.
  }
  return new Map<string, Page>();
}

export function cacheSource(root: string, file: string) {
  const path = join(root, 'public', file);
  const local = relative(root, path);
  for (const component of local.split('/')) {
    root = join(root, component);
    const stat = lstatSync(root, { throwIfNoEntry: false });
    if (!stat || stat.isSymbolicLink()) return;
    if (root === path) return stat.isFile() ? path : undefined;
  }
}

function cachedPage(
  route: PrerenderPlan['routes'][number],
  entries: ReadonlyMap<string, Page>,
  directory: string
) {
  const entry = entries.get(route.path);
  if (!route.input || entry?.input !== route.input) return;
  const page = entry.files.find((record) => record.route === route.path);
  if (!page?.contentType.includes('html') || !page.assets) return;
  const paths = new Set(entry.files.map((record) => record.route));
  if (
    paths.size !== entry.files.length ||
    page.assets.some((path) => !paths.has(path)) ||
    entry.files.some(
      (record) =>
        record.route !== route.path &&
        payloadPage(record.route) !== route.path &&
        !generatedAsset(record.route)
    )
  )
    return;
  try {
    for (const file of entry.files) {
      const source = cacheSource(directory, file.fileName);
      if (!source || hashBytes(readFileSync(source)) !== file.hash) return;
    }
  } catch {
    return;
  }
  return entry.files;
}

export function samplePageCache(
  plan: PrerenderPlan,
  directory: string,
  seed: string
) {
  const entries = readPageCache(plan, directory);
  const samples = new Map<
    string,
    { route: PrerenderPlan['routes'][number]; score: string }
  >();
  for (const route of plan.routes) {
    if (route.group === undefined || !cachedPage(route, entries, directory))
      continue;
    const score = hashBytes(JSON.stringify([seed, route.path]));
    const previous = samples.get(route.group);
    if (!previous || score < previous.score)
      samples.set(route.group, { route, score });
  }
  for (const { route } of samples.values()) route.sample = true;
}

export function takeCachedPages(
  plan: PrerenderPlan,
  part: number,
  directory?: string
) {
  const reuse = new Map<string, PrerenderFile[]>();
  const sample = new Map<string, PrerenderFile[]>();
  if (directory) {
    const entries = readPageCache(plan, directory);
    for (const route of plan.routes) {
      if (route.owner !== part) continue;
      const files = cachedPage(route, entries, directory);
      if (files) (route.sample ? sample : reuse).set(route.path, files);
    }
  }
  return { reuse, sample };
}

export function verifyCachedSamples(
  samples: ReadonlyMap<string, PrerenderFile[]>,
  fresh: ReadonlyMap<string, PrerenderFile>,
  rejectFile: string | undefined
) {
  for (const [page, expected] of samples) {
    const actual = pageFiles(page, fresh);
    if (
      actual?.length !== expected.length ||
      expected.some(({ route, fileName, hash, contentType }) => {
        const match = actual.find((file) => file.route === route);
        return (
          match?.fileName !== fileName ||
          match.hash !== hash ||
          match.contentType !== contentType
        );
      })
    ) {
      if (rejectFile) writeFileSync(rejectFile, `${page}\n`);
      throw new Error(
        `Rendered page cache differs from fresh output for ${page}`
      );
    }
  }
}

function pageFiles(path: string, records: ReadonlyMap<string, PrerenderFile>) {
  const page = records.get(path);
  if (!page?.contentType.includes('html') || !page.assets) return;
  const files = [page];
  for (const suffix of ['/_payload.json', '/_payload.js']) {
    const payload = records.get((path === '/' ? '' : path) + suffix);
    if (payload) files.push(payload);
  }
  for (const asset of page.assets) {
    const record = records.get(asset);
    if (!record) return;
    files.push(record);
  }
  return files;
}

export function writePageCacheReceipt(
  output: string,
  plan: PrerenderPlan,
  files: PrerenderFile[]
) {
  const records = new Map(files.map((file) => [file.route, file]));
  const entries: Page[] = [];
  for (const { path, input } of plan.routes) {
    if (!input) continue;
    const files = pageFiles(path, records);
    if (files) entries.push({ page: path, input, files });
  }
  writeFileSync(
    join(output, manifestName),
    JSON.stringify({
      version: 1,
      buildId: plan.buildId,
      clientAssets: plan.clientAssets,
      entries
    } satisfies Receipt)
  );
}

export function stagePageCache(output: string, destination: string) {
  const receipt = readReceipt(output);
  mkdirSync(destination);
  const copied = new Set<string>();
  for (const { files } of receipt.entries) {
    for (const { fileName } of files) {
      if (copied.has(fileName)) continue;
      const source = cacheSource(output, fileName);
      if (!source)
        throw new Error(`Missing validated page cache output: ${fileName}`);
      const target = join(destination, 'public', fileName);
      mkdirSync(dirname(target), { recursive: true });
      try {
        linkSync(source, target);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error;
        copyFileSync(source, target);
      }
      copied.add(fileName);
    }
  }
  writeFileSync(join(destination, manifestName), JSON.stringify(receipt));
}
