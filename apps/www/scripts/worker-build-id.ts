import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  constants,
  openSync,
  readFileSync,
  readlinkSync
} from 'node:fs';
import { join, relative } from 'node:path';
import type { Nuxt } from 'nuxt/schema';

type ContentManifest = {
  dump: Record<string, string[]>;
  collections: {
    name: string;
    source?: {
      cwd: string;
      prefix: string;
      repository?: unknown;
      getKeys?: () => Promise<string[]>;
      prepare?: (options: { rootDir: string }) => Promise<void>;
    }[];
  }[];
};

function git(cwd: string, ...args: string[]) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}

function contentManifest(nuxt: Nuxt) {
  const manifest = nuxt.options.build.templates.find(
    (template) =>
      typeof template === 'object' &&
      template.filename === 'content/manifest.ts'
  );
  return manifest && typeof manifest === 'object'
    ? (manifest as { options?: { manifest?: ContentManifest } }).options
        ?.manifest
    : undefined;
}

export function sampleWorkerDocs(nuxt: Nuxt, routes: ReadonlySet<string>) {
  for (const collection of contentManifest(nuxt)?.collections ?? []) {
    for (const source of collection.source ?? []) {
      const { getKeys, repository, prefix } = source;
      if (
        !getKeys ||
        !repository ||
        typeof repository !== 'object' ||
        !('url' in repository) ||
        repository.url !== 'https://github.com/kirchDev/duxt'
      )
        continue;

      // Keep every collection and its home page. The fixed crawl names the
      // other documentation pages whose inputs the check needs.
      source.getKeys = async () =>
        (await getKeys.call(source)).filter((key) => {
          if (key === 'index.md' || key === '.navigation.yml') return true;
          const path = key
            .replace(/(^|\/)\d+\./g, '$1')
            .replace(/(?:(?:^|\/)index)?\.md$/, '');
          return routes.has(`${prefix}/${path}`);
        });
    }
  }
}

export function prepareBuildSources(nuxt: Nuxt) {
  // Content prepares each language separately, even when it uses exactly
  // the same checkout. Resolve a public Duxt tag once per build and root.
  // Leave credentials, branches and other repositories to Content.
  const checkouts = new Map<string, string>();
  let elapsed = 0;
  for (const collection of contentManifest(nuxt)?.collections ?? []) {
    for (const source of collection.source ?? []) {
      const prepare = source.prepare;
      const { repository } = source;
      if (!repository || !prepare) continue;
      const tag =
        typeof repository === 'object' &&
        'url' in repository &&
        repository.url === 'https://github.com/kirchDev/duxt' &&
        'tag' in repository &&
        typeof repository.tag === 'string' &&
        Object.keys(repository).every((key) => key === 'url' || key === 'tag')
          ? repository.tag
          : undefined;
      source.prepare = async (options) => {
        const key = tag && JSON.stringify([options.rootDir, tag]);
        const cwd = key && checkouts.get(key);
        if (cwd) {
          source.cwd = cwd;
          return;
        }
        const start = performance.now();
        try {
          await prepare.call(source, options);
          if (key && source.cwd) checkouts.set(key, source.cwd);
        } finally {
          elapsed += performance.now() - start;
        }
      };
    }
  }
  return () => Math.round(elapsed);
}

export function workerSourceTimestamp(root: string) {
  return Number(
    git(
      root,
      'log',
      '-1',
      '--format=%ct',
      '--',
      'apps/www',
      'packages',
      'docs',
      'package.json',
      'pnpm-workspace.yaml',
      'pnpm-lock.yaml',
      'patches'
    ).trim()
  );
}

function readWorkerInput(file: string) {
  let descriptor: number;
  try {
    descriptor = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === 'ENOENT') return;
    if (code === 'ELOOP')
      return { symlink: true, bytes: Buffer.from(readlinkSync(file)) };
    throw error;
  }

  try {
    return { symlink: false, bytes: readFileSync(descriptor) };
  } finally {
    closeSync(descriptor);
  }
}

function workerInputHash(
  root: string,
  rootDir: string,
  content: ContentManifest,
  checkouts: string[],
  timestamp: number
) {
  const hash = createHash('sha256');
  const paths = git(root, 'ls-files', '-z', '-c', '-o', '--exclude-standard')
    .split('\0')
    .filter(Boolean);
  for (const path of [...new Set(paths)].sort()) {
    const input = readWorkerInput(join(root, path));
    if (!input) continue;
    const { symlink, bytes } = input;
    hash.update(JSON.stringify([path, symlink, bytes.length]));
    hash.update(bytes);
  }

  hash.update(
    JSON.stringify(
      checkouts
        .map((cwd) => [
          relative(rootDir, cwd),
          git(cwd, 'rev-parse', 'HEAD').trim()
        ])
        .sort()
    )
  );
  hash.update(JSON.stringify(content.dump));
  hash.update(
    JSON.stringify([
      process.version,
      process.platform,
      process.arch,
      timestamp,
      Object.entries(process.env)
        .filter(
          ([name]) =>
            /^(?:NUXT_|NITRO_|DUXT_)/.test(name) &&
            !name.startsWith('DUXT_NUXT_OWNER_') &&
            name !== 'DUXT_DEPLOY_DETERMINISM_DIR' &&
            name !== 'DUXT_DEPLOY_UNSTAGED' &&
            name !== 'DUXT_DEPLOY_OG_WITNESS'
        )
        .sort(([left], [right]) => left.localeCompare(right))
    ])
  );
  return hash.digest('hex');
}

/** `false` leaves the id alone: a split build has one of its own. */
export function setWorkerBuildId(nuxt: Nuxt, preparedBuildId?: string | false) {
  const { rootDir, runtimeConfig } = nuxt.options;
  const root = git(rootDir, 'rev-parse', '--show-toplevel').trim();
  // Content has resolved moving refs and parsed or restored every page by now.
  const content = contentManifest(nuxt);
  if (!content || !Object.keys(content.dump).length)
    throw new Error('Nuxt Content did not produce its build manifest');
  const checkouts = new Set<string>();
  for (const { source } of content.collections)
    for (const { repository, cwd } of source ?? [])
      if (repository) checkouts.add(cwd);
  let timestamp = workerSourceTimestamp(root);
  for (const cwd of checkouts)
    timestamp = Math.max(
      timestamp,
      Number(git(cwd, 'log', '-1', '--format=%ct').trim())
    );

  if (preparedBuildId !== false) {
    const buildId =
      preparedBuildId ??
      workerInputHash(root, rootDir, content, [...checkouts], timestamp);
    nuxt.options.buildId = buildId;
    runtimeConfig.app.buildId = buildId;
  }
  return new Date(timestamp * 1000).toISOString();
}
