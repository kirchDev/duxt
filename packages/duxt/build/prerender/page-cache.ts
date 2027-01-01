import {
  closeSync,
  copyFileSync,
  linkSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
  writeSync
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { z } from 'zod';
import { readShared } from './files.ts';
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
const analysisName = '.duxt-page-analysis.jsonl';
const digest = z.string().regex(/^[0-9a-f]{64}$/);
const receiptSchema = z.object({
  version: z.literal(1),
  buildId: digest,
  clientAssets: digest,
  entries: z.array(
    z.object({
      page: z.string(),
      input: digest,
      files: z.array(prerenderFileSchema),
      // The hash of the line that holds this page's analysis.
      analysis: digest.optional()
    })
  )
});

type Receipt = z.infer<typeof receiptSchema>;
type Page = Receipt['entries'][number];

/** What the build's own hooks derived from one page, by the hook's name for it. */
export type PageAnalysis = Record<string, unknown>;
const analysisSchema = z.tuple([
  z.string(),
  digest,
  z.record(z.string(), z.unknown())
]);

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
  matches?: (file: PrerenderFile) => boolean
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
  if (!matches || entry.files.every(matches)) return entry.files;
}

function cacheFileHashes(directory: string) {
  const hashes = new Map<string, string | undefined>();
  return ({ fileName, hash }: PrerenderFile) => {
    if (!hashes.has(fileName)) {
      try {
        const source = cacheSource(directory, fileName);
        hashes.set(fileName, source && hashBytes(readShared(source)));
      } catch {
        hashes.set(fileName, undefined);
      }
    }
    return hashes.get(fileName) === hash;
  };
}

/**
 * Plans from what the generation recorded, without its files: the shard that
 * owns a page restores the bytes, verifies them and renders the page on a miss.
 */
export function samplePageCache(
  plan: PrerenderPlan,
  directory: string,
  seed: string
) {
  const entries = readPageCache(plan, directory);
  const reuse = new Set<string>();
  const samples = new Map<
    string,
    {
      route: PrerenderPlan['routes'][number];
      score: string;
      files: PrerenderFile[];
    }
  >();
  for (const route of plan.routes) {
    const { group } = route;
    const files = group === undefined ? undefined : cachedPage(route, entries);
    route.reuse = Boolean(files);
    if (group === undefined || !files) continue;
    reuse.add(route.path);
    const score = hashBytes(JSON.stringify([seed, route.path]));
    const previous = samples.get(group);
    if (!previous || score < previous.score)
      samples.set(group, { route, score, files });
  }
  for (const { route, files } of samples.values()) {
    route.sample = true;
    route.sampleHash = pageHash(files);
    route.reuse = false;
    reuse.delete(route.path);
  }
  return reuse;
}

export function takeCachedPages(
  plan: PrerenderPlan,
  part: number,
  directory?: string
) {
  const reuse = new Map<string, PrerenderFile[]>();
  const sample = new Map<string, string>();
  const entries = directory && readPageCache(plan, directory);
  const matches = directory && cacheFileHashes(directory);
  for (const route of plan.routes) {
    if (route.owner !== part) continue;
    if (route.sampleHash) sample.set(route.path, route.sampleHash);
    else if (entries && matches && route.reuse !== false) {
      const files = cachedPage(route, entries, matches);
      if (!files) continue;
      if (route.sample) sample.set(route.path, pageHash(files));
      else reuse.set(route.path, files);
    }
  }
  return { reuse, sample };
}

export function verifyCachedSamples(
  samples: ReadonlyMap<string, string>,
  fresh: ReadonlyMap<string, PrerenderFile>,
  rejectFile: string | undefined
) {
  for (const [page, expected] of samples) {
    const actual = pageFiles(page, fresh);
    if (!actual || pageHash(actual) !== expected) {
      if (rejectFile) writeFileSync(rejectFile, `${page}\n`);
      throw new Error(
        `Rendered page cache differs from fresh output for ${page}`
      );
    }
  }
}

function pageHash(files: PrerenderFile[]) {
  return hashBytes(
    JSON.stringify(
      files
        .toSorted((a, b) =>
          a.route < b.route ? -1 : Number(a.route > b.route)
        )
        .map(({ route, fileName, hash, contentType }) => [
          route,
          fileName,
          hash,
          contentType
        ])
    )
  );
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
  files: PrerenderFile[],
  analysis?: ReadonlyMap<string, string>
) {
  const records = new Map(files.map((file) => [file.route, file]));
  const entries: Page[] = [];
  for (const { path, input } of plan.routes) {
    if (!input) continue;
    const files = pageFiles(path, records);
    if (files)
      entries.push({
        page: path,
        input,
        files: files.map(({ origin: _origin, ...file }) => file),
        ...(analysis?.has(path) && { analysis: analysis.get(path) })
      });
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

/**
 * The analysis of each page in the generation `plan` may reuse, by route. A
 * line counts only while it is, byte for byte, the one the generation's
 * receipt names for its page: any other costs that page a parse. It then holds
 * for the page only while the page's bytes are the ones it names.
 */
export function readPageAnalysis(
  plan: PrerenderPlan,
  directory: string | undefined
) {
  return readAnalysisLines(directory, readPageCache(plan, directory));
}

export function readAnalysisLines(
  directory: string | undefined,
  entries: ReadonlyMap<string, { analysis?: string }>
) {
  const known = new Map<string, { hash: string; value: PageAnalysis }>();
  if (!directory || !entries.size) return known;
  const recorded = new Set<string>();
  for (const { analysis } of entries.values())
    if (analysis) recorded.add(analysis);
  let data: Buffer;
  try {
    data = readFileSync(join(directory, analysisName));
  } catch {
    return known;
  }
  // One line a page: the whole file can exceed the longest string.
  for (let start = 0, end; (end = data.indexOf(10, start)) >= 0;) {
    const line = data.subarray(start, end);
    start = end + 1;
    const lineHash = hashBytes(line);
    if (!recorded.has(lineHash)) continue;
    try {
      const [route, hash, value] = analysisSchema.parse(
        JSON.parse(line.toString('utf8'))
      );
      if (entries.get(route)?.analysis === lineHash)
        known.set(route, { hash, value });
    } catch {
      // An analysis only saves work: an unreadable line leaves its page to a parse.
    }
  }
  return known;
}

/** Writes one line a page and returns the hash of each, for the receipt. */
export function writePageAnalysis(
  output: string,
  pages: Iterable<[route: string, hash: string, value: PageAnalysis]>
) {
  const lines = new Map<string, string>();
  const file = openSync(join(output, analysisName), 'w');
  try {
    for (const page of pages) {
      const line = JSON.stringify(page);
      writeSync(file, `${line}\n`);
      lines.set(page[0], hashBytes(line));
    }
  } finally {
    closeSync(file);
  }
  return lines;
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
  // The analysis belongs to the cache alone: it leaves the deployed output.
  const analysis = join(output, analysisName);
  if (!lstatSync(analysis, { throwIfNoEntry: false })?.isFile()) return;
  try {
    renameSync(analysis, join(destination, analysisName));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error;
    copyFileSync(analysis, join(destination, analysisName));
    rmSync(analysis);
  }
}
