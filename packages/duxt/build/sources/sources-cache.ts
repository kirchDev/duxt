import { createHash } from 'node:crypto';
import { existsSync, globSync, realpathSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { readDuxtBuildConfig } from '../config/duxt-app-config';
import type { DuxtBuildConfig } from '../config/duxt-app-config';
import { duxtLayerDirectory } from '../config/duxt-contributions';
import { redactRemote, resolveLatestRefs } from './sources-git';
import type { DuxtSource, DuxtSourcesOptions } from './sources-resolve';
import {
  expandSources,
  isLatestRef,
  refIsTag,
  refName,
  repoUrl
} from './sources-resolve';

/**
 * What a CI run may keep of `.data/content`, and under which key.
 *
 * Content downloads every remote source into `.data/content/` and keys the
 * directory by repository AND ref — `github.com-kirchDev-workflows-v0.7.0` is
 * the shape. That directory is a working-copy artefact: it does not survive a
 * runner, so a site reading five refs re-clones all five on every pull request
 * for content that has not moved.
 *
 * Two questions decide whether caching it is safe, and this file answers both
 * as data rather than as prose in a workflow:
 *
 * THE KEY IS THE RESOLVED SOURCE LIST, nothing else. A key over
 * `pnpm-lock.yaml` is wrong in both directions — it moves when no source did,
 * and it stands still when a `latest` tag moves underneath it. So the digest is
 * taken over the (repository, ref) pairs the resolver produced, `latest`
 * already replaced by the tag it means; passing an unresolved one is refused
 * outright rather than hashed, because the resulting key would restore last
 * release's checkout into this release's build.
 *
 * THE CACHE HOLDS PUBLIC SOURCES ONLY. A GitHub Actions cache written on a
 * branch is readable by every pull request against it, forks included, so a
 * private checkout put there is a private repository handed to anyone who can
 * open a pull request. So the list names the folder of each source and nothing
 * else in `.data/content`, and every repository in it has to answer without a
 * sign-in. One that does not, or whose folder is in doubt, disables the cache
 * entirely — never partially, which would expose the checkout AND still
 * download it. So does a `content.config` of the site's own, because nothing here
 * knows what its collections download, or with which sign-in.
 *
 * WHAT THIS DOES NOT HAVE TO GUARD IS STALENESS. `downloadGitRepository` in
 * `@nuxt/content` asks the remote for the ref's hash on every build and
 * compares it with the `.content.cache.json` it wrote beside the checkout. A
 * branch that moved is fetched again, and `source-checkout.ts` makes sure the
 * files follow, which Content alone does not. An unreachable remote fails the
 * build instead of quietly answering from the cache. That is what makes a key
 * over ref NAMES sufficient: being wrong costs a download, not a wrong page.
 */

/** Where Content puts the downloads, relative to a site's root. */
export const DUXT_CONTENT_CACHE_DIR = '.data/content';

/**
 * Bumped when what lands in `.data/content` changes shape rather than content.
 *
 * A cache entry written by an older layer may hold directories a newer one no
 * longer understands, and a restored one of those is worse than no cache. The
 * marker makes that a miss instead of a puzzle.
 *
 * Entries up to `v2` hold the whole directory. No key from here on finds one.
 */
const KEY_VERSION = 'v3';

/** The heredoc marker `--github` wraps its one multi-line value in. */
const OUTPUT_DELIMITER = '__DUXT_CACHE__';

/** One repository-and-ref pair Content downloads for the resolved list. */
export interface DuxtRemoteCacheEntry {
  /** The URL Content clones, exactly as `sources.ts` hands it over. */
  url: string;
  /** `tag:<name>`, `branch:<name>`, or `default` for the repository's HEAD. */
  ref: string;
}

export interface DuxtSourcesCacheKey {
  /** Whether the downloads may be carried between runs at all. */
  cacheable: boolean;
  /** Whether anyone can read every repository. Absent if none was asked. */
  verified?: boolean;
  /** Why it may not be, in one line fit for a CI log. Absent when it may. */
  reason?: string;
  /** The cache key, or `''` when there is nothing to cache. */
  key: string;
  /** The pairs the key was taken over, sorted. */
  entries: DuxtRemoteCacheEntry[];
  /** The directory the downloads land in, relative to where the command ran. */
  path: string;
  /** The folders in `path` a cache action may take. None if one is in doubt. */
  paths: string[];
}

/**
 * The folder Content clones a repository and ref into, or undefined in doubt.
 *
 * Only for a plain `https://host.tld/owner/name`. Content reads a longer path in
 * ways of its own, and it leaves a subdomain and a port out of the name, so two
 * repositories can share such a folder. Nothing here can say which one is in it.
 */
function downloadFolder(url: string, ref: string): string | undefined {
  const [, host, owner, name] =
    /^https:\/\/([\w-]+\.[\w-]+)\/([\w.-]+)\/([\w.-]+)$/i.exec(url) ?? [];
  if (!host || !owner || !name) return undefined;

  // `main` is what Content writes for a source without a ref.
  const named = ref === 'default' ? 'main' : ref.slice(ref.indexOf(':') + 1);
  const short = createHash('sha256').update(`'${named}'`).digest('base64url');
  const folder = /^[\w.-]+$/.test(named)
    ? named
    : `${named.replace(/[^\w.-]+/g, '-')}-${short.slice(0, 8)}`;

  return [
    host.toLowerCase(),
    owner,
    name.replace(/\.git$/, ''),
    ref.startsWith('tag:') ? `tag-${folder}` : folder
  ].join('-');
}

/**
 * The folders a cache action should carry, one per download in the list.
 *
 * NAMED ONE BY ONE, never as the directory they are in. That one also holds
 * `contents.sqlite`, the OUTPUT of reading the Markdown: a restored one answers
 * for a parser that has since changed, and the page silently does not update.
 * And it holds the downloads of the collections a site declares itself, about
 * which a source list says nothing.
 *
 * Each repository is there once more at its default HEAD, for `_partials/`.
 *
 * All or none: a list with a doubtful folder is empty.
 */
export function duxtSourcesCachePaths(
  path: string,
  entries: DuxtRemoteCacheEntry[] = []
): {
  path: string;
  paths: string[];
} {
  const folders = entries.flatMap(({ url, ref }) => [
    downloadFolder(url, ref),
    downloadFolder(url, 'default')
  ]);

  return {
    path,
    paths: folders.includes(undefined)
      ? []
      : [...new Set(folders)].sort().map((folder) => `${path}/${folder}`)
  };
}

/**
 * The repositories and refs a resolved source list names, deduplicated.
 *
 * ONE ENTRY PER DOWNLOAD, not per collection: five languages over one tree are
 * ten collections and one clone, because Content keys the checkout by
 * repository and ref and every collection reads the same directory.
 *
 * A source read off disk contributes nothing, `origin` included — `origin`
 * names a repository for the edit links and downloads none of it.
 *
 * Not listed, and deliberately: the `_partials/` collection clones each remote
 * repository once more at its default HEAD. It is a clone of a repository this
 * list already names, so it rides along on the same key; putting a synthetic
 * `default` ref in a list whose purpose is to say which refs were RESOLVED
 * would read as a source nobody declared.
 */
export function duxtRemoteCacheEntries(
  sources: DuxtSource[],
  options: DuxtSourcesOptions = {}
): DuxtRemoteCacheEntry[] {
  const seen = new Map<string, DuxtRemoteCacheEntry>();

  for (const { ref, effective } of expandSources(sources, options)) {
    if (!effective.repo) continue;

    const used = effective.ref ?? ref;

    if (used && isLatestRef(used)) {
      throw new Error(
        'duxt: a cache key cannot be taken over an unresolved `latest` ref — ' +
          'resolve the source list with `resolveLatestRefs` first.'
      );
    }

    const entry: DuxtRemoteCacheEntry = {
      url: repoUrl(effective.repo),
      ref: used
        ? `${refIsTag(used) ? 'tag' : 'branch'}:${refName(used)}`
        : 'default'
    };

    seen.set(`${entry.url} ${entry.ref}`, entry);
  }

  return [...seen.values()].sort(
    (left, right) =>
      left.url.localeCompare(right.url) || left.ref.localeCompare(right.ref)
  );
}

/**
 * A remote whose checkout may sit in a cache every pull request can read.
 *
 * Public means an unauthenticated `https://` clone and nothing else. An SSH
 * remote is authenticated by definition — it is the form that exists to carry a
 * key — and a URL with userinfo carries the credential in the declaration. Both
 * are refused rather than reasoned about: this decides who may read a
 * repository, and a rule with exceptions in it is one nobody can audit.
 *
 * `owner/name`, the shorthand the vast majority of sources are written in,
 * becomes `https://github.com/owner/name` and is public.
 */
function privateRemoteReason(repo: string): string | undefined {
  const named = redactRemote(repo);

  if (!repo.includes('://')) {
    // `git@github.com:owner/name` — scp syntax, which is not a URL at all and
    // would otherwise be pasted onto the GitHub prefix by `repoUrl`.
    return /^[^/]+@/.test(repo)
      ? `remote source ${named} is not a public https:// URL`
      : undefined;
  }

  let url: URL;
  try {
    url = new URL(repo);
  } catch {
    return `remote source ${named} is not a URL this can vouch for`;
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return `remote source ${named} is not a public https:// URL`;
  }

  return url.username || url.password
    ? `remote source ${named} carries credentials, so its checkout is not public`
    : undefined;
}

/** No cache at all, so no folder is named either. */
function declined(
  reason: string,
  entries: DuxtRemoteCacheEntry[],
  path = DUXT_CONTENT_CACHE_DIR
): DuxtSourcesCacheKey {
  return { cacheable: false, reason, key: '', entries, path, paths: [] };
}

/**
 * The cache key for a resolved source list, or the reason there is none.
 *
 * Pure, and takes the list a caller has already run through `resolveLatestRefs`
 * — the same split `sources.ts` and `sources-git.ts` keep, so the rule is
 * testable without git and without a network. It judges by the addresses alone:
 * `duxtSourcesCache` asks whether they are public and what the folders hold.
 */
export function duxtSourcesCacheKey(
  sources: DuxtSource[],
  options: DuxtSourcesOptions = {}
): DuxtSourcesCacheKey {
  const entries = duxtRemoteCacheEntries(sources, options);

  if (!entries.length) {
    return declined(
      'no remote sources — nothing is downloaded, so there is nothing to cache',
      entries
    );
  }

  // Over the SAME expansion the entries came from, so every repository that is
  // downloaded is one that was checked. Walking `source.repo` and
  // `source.locales` by hand missed a private repository named by a locale
  // override inside `refs[]` — downloaded, cached, and never looked at.
  for (const { effective } of expandSources(sources, options)) {
    const reason = effective.repo
      ? privateRemoteReason(effective.repo)
      : undefined;
    if (reason) return declined(reason, entries);
  }

  // A SPACE AND A NEWLINE are enough to separate the fields unambiguously: git
  // forbids both in a refname outright, and a URL carrying either is not one
  // `repoUrl` would hand to `git`. So no two different lists can hash the same
  // string, and the digest's input stays something a person can print and read.
  const digest = createHash('sha256')
    .update(entries.map((entry) => `${entry.url} ${entry.ref}`).join('\n'))
    .digest('hex');

  return {
    cacheable: true,
    key: `duxt-content-${KEY_VERSION}-${digest}`,
    entries,
    ...duxtSourcesCachePaths(DUXT_CONTENT_CACHE_DIR, entries)
  };
}

/**
 * Whether anyone can read a repository. Asked as Content asks before it
 * downloads, but with no credentials. No answer is a no.
 */
async function readableByAnyone(url: string): Promise<boolean> {
  try {
    const response = await fetch(`${url}/info/refs?service=git-upload-pack`, {
      signal: AbortSignal.timeout(10_000)
    });
    await response.body?.cancel();
    return (
      response.ok &&
      response.headers.get('content-type') ===
        'application/x-git-upload-pack-advertisement'
    );
  } catch {
    return false;
  }
}

/** Why it is not certain what the folders of public sources hold, if it is not. */
function folderDoubt(
  entries: DuxtRemoteCacheEntry[],
  directories: string[]
): string | undefined {
  const entry = entries.find(({ url, ref }) => !downloadFolder(url, ref));
  if (entry) {
    return `remote source ${redactRemote(entry.url)} is not written as https://host.tld/owner/name, so its folder is not known here`;
  }

  const duxt = realpathSync(duxtLayerDirectory);
  for (const cwd of directories) {
    if (!existsSync(cwd) || realpathSync(cwd) === duxt) continue;
    // Every place Content's loader looks in.
    const [file] = globSync(
      ['content.config*', '.config/content*', '.contentrc'],
      { cwd }
    );
    if (file) {
      return `${relative(process.cwd(), join(cwd, file))} declares collections of its own, and what they download is not known here`;
    }
  }
}

export interface DuxtSourcesCacheOptions {
  /** The site being keyed — where `app.config.ts` and `.data/` live. */
  rootDir?: string;
  /** The site's directories and those of the layers it extends. */
  directories?: string[];
}

/**
 * The cache key for a site, once every repository in it was read.
 *
 * An address does not say whether a repository is public, so each is asked, and
 * only an answer without a sign-in lets the downloads be kept.
 *
 * The one impure function here, and the only one that needs git — `latest` is a
 * tag the remote has to be asked about, and asking is exactly what makes the
 * key describe what will be downloaded rather than what was written down.
 *
 * The command supplies the directories Nuxt resolved after async discovery.
 * Without them, only the site's own are read.
 */
export async function duxtSourcesCache(
  options: DuxtSourcesCacheOptions = {},
  buildConfig?: DuxtBuildConfig
): Promise<DuxtSourcesCacheKey> {
  // ABSOLUTE, always. `readDuxtBuildConfig` hands the path to a module loader,
  // which resolves a bare `apps/www/app/app.config.ts` as a PACKAGE specifier and
  // reports a missing module — a site whose config was found reads identically
  // to one whose sources are all local, and the cache silently never fires.
  const rootDir = resolve(options.rootDir ?? process.cwd());
  const directories = options.directories ?? [rootDir, join(rootDir, 'app')];
  const config = buildConfig ?? readDuxtBuildConfig(directories);

  const result = duxtSourcesCacheKey(
    resolveLatestRefs(config?.sources ?? [{ path: 'docs' }]),
    config?.sourceOptions ?? {}
  );

  // Reported relative to where the COMMAND runs, not to the site: a workflow
  // hands this straight to a cache action, whose paths are workspace-relative
  // and whose site usually sits in a subdirectory of it.
  const absolute = join(rootDir, DUXT_CONTENT_CACHE_DIR);
  const here = relative(process.cwd(), absolute);
  const path = here && !here.startsWith('..') ? here : absolute;
  if (!result.cacheable) return { ...result, path };

  const { entries } = result;
  const urls = [...new Set(entries.map(({ url }) => url))];
  const readable = await Promise.all(urls.map(readableByAnyone));
  const closed = urls[readable.indexOf(false)];
  if (closed) {
    return declined(
      `remote source ${redactRemote(closed)} could not be read without signing in`,
      entries,
      path
    );
  }

  const doubt = folderDoubt(entries, directories);
  return doubt
    ? { ...declined(doubt, entries, path), verified: true }
    : { ...result, verified: true, ...duxtSourcesCachePaths(path, entries) };
}

/**
 * The command, in the two shapes anyone asks for it.
 *
 * `--github` writes the `name=value` lines a step appends to `$GITHUB_OUTPUT`;
 * bare, it writes what a person needs to see why the key is what it is.
 *
 * ALWAYS EXIT 0. "This site has nothing worth caching" is an answer, not a
 * failure — a repository with no remote sources is an ordinary one, and a job
 * that asked for the key should skip the cache rather than go red.
 */
export function runDuxtSourcesCacheCli(
  argv: string[],
  data: DuxtSourcesCacheKey
): { output: string; exitCode: number } {
  if (argv.includes('--github')) {
    const lines = [
      `cacheable=${data.cacheable}`,
      // Apart from `cacheable`, which a command before 0.33 also prints for
      // repositories nobody has asked about.
      `verified=${Boolean(data.verified)}`,
      `path=${data.path}`,
      `key=${data.key}`,
      // `paths` is several lines, and `$GITHUB_OUTPUT` takes a multi-line value
      // only as a heredoc. The delimiter is fixed rather than generated because
      // every value here is a folder name this file built: none of them can
      // contain a line of its own, let alone this one.
      `paths<<${OUTPUT_DELIMITER}`,
      ...data.paths,
      OUTPUT_DELIMITER
    ];

    if (data.reason) lines.push(`reason=${data.reason}`);

    return { output: lines.join('\n'), exitCode: 0 };
  }

  const lines = data.cacheable
    ? [
        `key    ${data.key}`,
        ...data.paths.map((path) => `path   ${path}`),
        '',
        'Keyed over:'
      ]
    : [`Not cached: ${data.reason}`, '', 'Remote sources:'];

  // REDACTED here too. The `--github` output never carries a URL, but this
  // listing did, verbatim — and a terminal, a pasted log or a screenshot is as
  // public as the CI log `redactRemote` was written for.
  for (const entry of data.entries) {
    lines.push(`  ${redactRemote(entry.url)}  ${entry.ref}`);
  }
  if (!data.entries.length) lines.push('  (none)');

  return { output: lines.join('\n'), exitCode: 0 };
}
