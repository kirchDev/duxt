import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  cpSync,
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { Nuxt } from '@nuxt/schema';
import type { ContentManifest } from '../content/content-statements';
import { readRegularFile, readShared } from './files';

const excluded = new Set([
  'node_modules',
  '.git',
  '.nuxt',
  '.output',
  '.data',
  '.cache',
  '.turbo',
  'dist',
  'coverage'
]);

function* files(dir: string, root = dir): Generator<string> {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : Number(a.name > b.name)
  )) {
    if (excluded.has(entry.name) || entry.name.startsWith('.duxt-prerender-'))
      continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path, root);
    else if (entry.isFile()) yield relative(root, path);
  }
}

function git(cwd: string, ...args: string[]) {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 32 * 1024 * 1024
    }).trimEnd();
  } catch {
    return '';
  }
}

function* siteFiles(root: string) {
  if (existsSync(join(root, '.git'))) {
    yield* [
      ...new Set(
        git(root, 'ls-files', '-z', '-c', '-o', '--exclude-standard').split(
          '\0'
        )
      )
    ]
      .filter(Boolean)
      .sort();
  } else {
    yield* files(root);
  }
}

export type ResolvedManifest = ContentManifest & {
  collections?: {
    name: string;
    source?: { cwd: string; repository?: unknown }[];
  }[];
};

export interface PageInputs {
  /** The rows of Content's dump that every page depends on, or all of them. */
  dump?: ContentManifest['dump'];
  content: unknown;
  byPath: ReadonlyMap<string, readonly string[]>;
  /** Place translations near each other when partitioning a fresh build. */
  groupTranslations?: boolean;
  ignoreWorkspaceFile?: (path: string) => boolean;
  remoteIdentity?: (collection: string, cwd: string) => string | undefined;
}

export type PageInputPolicy = (
  nuxt: Nuxt,
  manifest: ResolvedManifest
) => PageInputs;

export function resolvedContent(nuxt: Nuxt) {
  const template = nuxt.options.build.templates.find(
    (template) =>
      typeof template === 'object' &&
      template.filename === 'content/manifest.ts'
  );
  return template && typeof template === 'object'
    ? (template.options as { manifest?: ResolvedManifest } | undefined)
        ?.manifest
    : undefined;
}

export function splitBuildId(
  nuxt: Nuxt,
  preset: string | undefined,
  ignored: readonly string[],
  shared?: {
    dump?: ContentManifest['dump'];
    content: unknown;
    ignoreWorkspaceFile: (path: string) => boolean;
    remoteIdentity: (collection: string, cwd: string) => string | undefined;
  }
) {
  const { rootDir, workspaceDir, app, i18n } = nuxt.options;
  const manifest = resolvedContent(nuxt);
  if (!manifest)
    throw new Error('Nuxt Content did not resolve the site snapshot.');

  const hash = createHash('sha256');
  function add(label: string, data: Buffer | string) {
    hash.update(JSON.stringify([label, Buffer.byteLength(data)]));
    hash.update(data);
  }
  const skip = ignored.map((path) => resolve(path));
  function addFiles(label: string, dir: string, paths: Iterable<string>) {
    for (const file of paths) {
      if (
        file
          .split('/')
          .some(
            (part) => excluded.has(part) || part.startsWith('.duxt-prerender-')
          )
      )
        continue;
      const path = join(dir, file);
      if (skip.some((entry) => path === entry || path.startsWith(`${entry}/`)))
        continue;
      const data = readRegularFile(path, readShared);
      if (data) add(`${label}/${file}`, data);
    }
  }
  const root =
    git(workspaceDir, 'rev-parse', '--show-toplevel') || workspaceDir;
  const paths = siteFiles(root);
  addFiles(
    'workspace',
    root,
    shared
      ? [...paths].filter((path) => !shared.ignoreWorkspaceFile(path))
      : paths
  );
  for (const [index, layer] of nuxt.options._layers.entries()) {
    const dir = layer.cwd;
    if (
      dir.startsWith(`${root}/`) &&
      !relative(root, dir).split('/').includes('node_modules')
    )
      continue;
    if (dir !== root) addFiles(`layer/${index}`, dir, files(dir));
  }
  // The collections of a repository share its checkout: on duxt.app 172 of them
  // have 34, and starting Git from a build of 3 GB takes 10 to 20 ms each time.
  const heads = new Map<string, string>();
  const head = (cwd: string) => {
    if (!heads.has(cwd)) heads.set(cwd, git(cwd, 'rev-parse', 'HEAD'));
    return heads.get(cwd);
  };
  for (const collection of manifest.collections ?? []) {
    for (const [index, source] of (collection.source ?? []).entries()) {
      if (!source.repository) continue;
      const label = `${collection.name}/${index}`;
      const revision =
        shared?.remoteIdentity(collection.name, source.cwd) ?? head(source.cwd);
      if (!revision)
        throw new Error(`Cannot identify the resolved revision of ${label}.`);
      add(label, revision);
    }
  }
  // Row by row: as one JSON text the dump of a large site takes four times as
  // long, most of it for escaping. Not as UTF-8 either, which makes the same
  // character of every lone surrogate.
  for (const [name, rows] of Object.entries(shared?.dump ?? manifest.dump)) {
    add(`dump/${name}`, String(rows.length));
    for (const row of rows) add('row', Buffer.from(row, 'utf16le'));
  }
  if (shared) add('content', JSON.stringify(shared.content));
  const runtime = {
    ...nuxt.options.runtimeConfig,
    app: { ...nuxt.options.runtimeConfig.app, buildId: undefined }
  };
  add(
    'configuration',
    JSON.stringify(
      {
        preset: preset ?? process.env.NITRO_PRESET,
        site: relative(root, rootDir),
        app,
        runtime,
        i18n: {
          locales: i18n?.locales,
          defaultLocale: i18n?.defaultLocale,
          strategy: i18n?.strategy
        },
        node: process.version,
        env: Object.entries(process.env)
          .filter(
            ([key]) =>
              /^(NUXT_|NITRO_|DUXT_)/.test(key) &&
              !key.startsWith('DUXT_NUXT_OWNER_') &&
              key !== 'DUXT_DEPLOY_OG_WITNESS' &&
              key !== 'DUXT_PRERENDER_CONTENT_CACHE' &&
              key !== 'DUXT_PRERENDER_RENDER_HISTORY' &&
              key !== 'DUXT_PRERENDER_WORKERS' &&
              !key.startsWith('DUXT_PRERENDER_PAGE_CACHE') &&
              (!shared || key !== 'DUXT_DEPLOY_SITEMAP_TIMESTAMP') &&
              key !== 'NUXT_TELEMETRY_DISABLED'
          )
          .sort(([a], [b]) => (a < b ? -1 : Number(a > b)))
      },
      (_key, value: unknown) =>
        typeof value === 'string' && value.startsWith(`${root}/`)
          ? `<workspace>/${relative(root, value)}`
          : value
    )
  );
  return hash.digest('hex');
}

const manifests = ['client.manifest.mjs', 'client.precomputed.mjs'];
const entryChunk = 'client.entry.mjs';

export async function captureClient(nuxt: Nuxt, snapshot: string) {
  const { buildDir } = nuxt.options;
  cpSync(join(buildDir, 'dist/client'), join(snapshot, 'client'), {
    recursive: true
  });
  for (const manifest of manifests)
    copyFileSync(
      join(buildDir, 'dist/server', manifest),
      join(snapshot, manifest)
    );
  const entry = await nuxt.buildOutputs?.entryChunkName?.();
  if (entry !== undefined) writeFileSync(join(snapshot, entryChunk), entry);
  return clientAssets(snapshot);
}

export function restoreClient(nuxt: Nuxt, snapshot: string, expected: string) {
  if (clientAssets(snapshot) !== expected)
    throw new Error('Client assets differ from the inventory.');
  const { buildDir } = nuxt.options;
  // Nitro publishes from the Nuxt build directory, which the bundler just populated.
  const client = join(buildDir, 'dist/client');
  rmSync(client, { recursive: true });
  cpSync(join(snapshot, 'client'), client, { recursive: true });
  for (const manifest of manifests)
    copyFileSync(
      join(snapshot, manifest),
      join(buildDir, 'dist/server', manifest)
    );
  const entry = join(snapshot, entryChunk);
  if (nuxt.buildOutputs && existsSync(entry)) {
    const source = readFileSync(entry, 'utf8');
    nuxt.buildOutputs.entryChunkName = () => source;
  }
}

function clientAssets(snapshot: string) {
  const hash = createHash('sha256');
  const paths = [
    ...manifests,
    ...(existsSync(join(snapshot, entryChunk)) ? [entryChunk] : []),
    ...[...files(join(snapshot, 'client'))].map((path) => `client/${path}`)
  ];
  for (const path of paths) {
    const data = readFileSync(join(snapshot, path));
    hash.update(JSON.stringify([path, data.length]));
    hash.update(data);
  }
  return hash.digest('hex');
}
