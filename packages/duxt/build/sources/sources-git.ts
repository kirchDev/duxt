import { execFileSync } from 'node:child_process';
import { useSnapshotTags } from '../prerender/source-snapshot';
import type {
  DuxtRef,
  DuxtSource,
  DuxtSourceReleases,
  DuxtVersionTag
} from './sources-resolve';
import {
  compareVersionTags,
  expandSources,
  isLatestRef,
  newestTag,
  parseVersionTag,
  refIsTag,
  refName,
  repoUrl,
  tagBelongsTo
} from './sources-resolve';

/**
 * Resolve the `latest` shorthand into the tag it means.
 *
 * Node-only, and separate from `sources-resolve.ts` for the same reason
 * `sources.ts` is: that file is read by the browser half of the layer, and
 * `node:child_process` cannot be bundled for it.
 *
 * Every part of the build must agree on the answer — `sources.ts` declares the
 * collections, `modules/config.ts` resolves the manifest the theme reads — so
 * the answer is cached per repository for the life of the process. Two calls to
 * `git ls-remote` a second apart could otherwise straddle a release and leave
 * the site with a collection no route points at.
 *
 * On `globalThis`, because Nuxt loads each module through a loader of its own:
 * a variable here exists once per module that imports this file, and a build
 * asked git seven times.
 */
const cacheKey = Symbol.for('duxt.sourceTags');
const shared = globalThis as typeof globalThis & {
  [cacheKey]?: Map<string, RepoTags>;
};

/**
 * Drop the answers of the run before this one. A dev server restarts Nuxt
 * inside its process, and a restart is how it learns of a new release.
 */
export function forgetSourceTags(): void {
  delete shared[cacheKey];
}

/** What git has answered since then, by repository. */
export function sourceTagsRead(): ReadonlyMap<string, RepoTags> {
  return shared[cacheKey] ?? new Map();
}

/**
 * What one repository's tags came back as.
 *
 * A `git` that could not run and a repository that has never been tagged both
 * leave an empty list, and only the second is a configuration mistake. Keeping
 * the failure beside the list is what lets the callers below say which one
 * happened instead of telling a maintainer to fix a source that is fine.
 */
interface RepoTags {
  tags: string[];
  /** Git's own lines: the object behind each tag as well as its name. */
  listing?: string[];
  /** Git's own reason, where the command failed outright. */
  failure?: string;
}

/**
 * What a repository URL is allowed to look like before it is handed to `git`.
 *
 * An allowlist rather than a check for a leading dash, because the argument
 * reaches a command: `git ls-remote --upload-pack=<anything>` runs that
 * anything, and every value that is not a URL is easier to reject than to
 * reason about. One quantifier over one character class, so the test itself
 * cannot be the next finding.
 */
const REMOTE_URL = /^(?:https?:\/\/|ssh:\/\/|git@)[\w.~:/?#@!$&'()*+,;=%-]+$/;

/**
 * The URL a remote's tags are read from, refused unless it is one we will run.
 *
 * Separate from the command below, and called OUTSIDE its try: refusing a URL
 * is this layer's own decision about a value a maintainer wrote, not git
 * failing to read it, so it must reach the build as itself.
 */
function remoteUrl(repo: string): string {
  const url = repoUrl(repo);

  if (!REMOTE_URL.test(url)) {
    throw new Error(
      `duxt: refusing to read tags from ${JSON.stringify(redactRemote(url))}`
    );
  }

  return url;
}

/** The tags in git's own lines, which name the object as well for a remote. */
export function tagNames(listing: readonly string[]): string[] {
  return listing
    .map((line) => line.trim().split(/\s+/).pop() ?? '')
    .map((ref) => ref.replace(/^refs\/tags\//, ''))
    .filter(Boolean);
}

/**
 * A remote named without whatever made it private.
 *
 * It is printed into a CI log, which on a public repository is a public
 * artefact — so the one thing it must never repeat is the token that lets the
 * build in.
 */
export function redactRemote(repo: string): string {
  if (repo.includes('://')) {
    try {
      const url = new URL(repo);
      url.username = '';
      url.password = '';
      return url.toString();
    } catch {
      return repo.replace(/\/\/[^/@]*@/, '//');
    }
  }

  return repo.replace(/^[^/]+@/, '');
}

/** How a message names the source it is about. */
export const sourceName = ({ repo }: DuxtSource) =>
  repo ? redactRemote(repo) : 'this repository';

/** Git's own account of why it failed, as one line. */
function gitFailure(error: unknown): string {
  const stderr = (error as { stderr?: unknown }).stderr;
  const text =
    typeof stderr === 'string'
      ? stderr
      : Buffer.isBuffer(stderr)
        ? stderr.toString('utf8')
        : error instanceof Error
          ? error.message
          : String(error);

  return (
    text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .at(-1) ?? 'git produced no output'
  );
}

/** Where a repository's tags come from, which is git unless a caller knows. */
type TagReader = (repo: string | undefined) => RepoTags;

function tagsOf(repo: string | undefined): RepoTags {
  return useSnapshotTags(repo, () => readTags(repo));
}

function readTags(repo: string | undefined): RepoTags {
  const cache = (shared[cacheKey] ??= new Map());
  const key = repo ?? '.';
  const cached = cache.get(key);
  if (cached) return cached;

  // Before the try, so a refused URL is never dressed up as a git failure.
  const url = repo ? remoteUrl(repo) : undefined;

  let found: RepoTags;

  try {
    const output = execFileSync(
      'git',
      url
        ? // `--end-of-options` so a URL that survived the test above is still
          // read as a URL and never as an option.
          ['ls-remote', '--tags', '--refs', '--end-of-options', url]
        : ['tag', '--list'],
      // stderr is piped rather than dropped: it is the only place git says WHY
      // it could not answer, and that reason is what the errors below carry.
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );

    const listing = output.split('\n').filter(Boolean);
    found = { tags: tagNames(listing), listing };
  } catch (error) {
    // Reported by the caller, which knows which source asked.
    found = { tags: [], failure: gitFailure(error) };
  }

  cache.set(key, found);
  return found;
}

/**
 * The tags a source publishes from, or an error naming git as the reason there
 * are none.
 *
 * `what` is the caller's own words for the thing that asked — the `latest`
 * shorthand or a release selection — so an unreachable remote reads as an
 * unreachable remote in both, and neither sends a maintainer to edit a source
 * that was never wrong.
 */
function tagsFor(source: DuxtSource, what: string, read: TagReader): string[] {
  const found = read(source.repo);

  if (found.failure) {
    throw new Error(
      `duxt: ${what} on ${sourceName(source)} could not read ` +
        `its tags — git failed: ${found.failure}`
    );
  }

  return found.tags;
}

/**
 * The version tags a source may publish from: every tag that reads as a
 * version and belongs to the source's `tagComponent`, when it names one.
 *
 * A family of components shares one version line, so one release is often
 * tagged once per member — `duxt@v0.10.0` beside `duxt-typesense@v0.10.0`.
 * Those are one version, kept once, from the member listed first.
 */
function versionTags(
  tags: string[],
  component: string | readonly string[] | undefined
): { tag: string; version: DuxtVersionTag }[] {
  const matching = tags
    .map((tag) => ({ tag, version: parseVersionTag(tag) }))
    .filter(
      (entry): entry is { tag: string; version: DuxtVersionTag } =>
        Boolean(entry.version) && tagBelongsTo(entry.version!, component)
    );
  if (typeof component === 'string' || !component) return matching;

  const rank = (entry: { version: DuxtVersionTag }) =>
    entry.version.component
      ? component.indexOf(entry.version.component)
      : component.length;
  const byVersion = new Map<string, { tag: string; version: DuxtVersionTag }>();
  for (const entry of matching) {
    const key = versionKey(entry.version);
    const kept = byVersion.get(key);
    if (!kept || rank(entry) < rank(kept)) byVersion.set(key, entry);
  }
  return [...byVersion.values()];
}

/** One version regardless of who tagged it or whether it carries a `v`. */
const versionKey = (version: DuxtVersionTag) =>
  version.numbers.join('.') + (version.pre ? `-${version.pre}` : '');

/** How a source's tag restriction reads in an error, or nothing without one. */
const componentClause = (source: DuxtSource) => {
  const names = source.tagComponent;
  if (!names || names.length === 0) return '';
  return typeof names === 'string'
    ? ` for the component "${names}"`
    : ` for the components ${names.map((name) => `"${name}"`).join(', ')}`;
};

/**
 * The line a release belongs to under a selection: `2.1` for `minor`, `2` for
 * `major`. `line` is SemVer's own promise — a major from 1.0 on, a minor
 * before it, where every minor may break — so `0.6` and `2`.
 */
function releaseLine(
  version: DuxtVersionTag,
  select: Exclude<DuxtSourceReleases['select'], 'all'>
): string {
  const [major = 0, minor = 0] = version.numbers;
  if (select === 'major') return String(major);
  if (select === 'line' && major > 0) return String(major);
  return `${major}.${minor}`;
}

/** One selected release: its tag, its line, and the line's other releases. */
interface SelectedRelease {
  tag: string;
  /** Absent under `all`, which groups nothing. */
  line?: string;
  /** The line's other tags, newest first — the URLs it replaces. */
  older: string[];
}

/** Tags selected by a source's explicit release policy, newest first. */
function releaseTags(
  tags: string[],
  releases: DuxtSourceReleases,
  component: string | readonly string[] | undefined
): SelectedRelease[] {
  const { min } = releases;
  const parsed = versionTags(tags, component)
    .filter((entry) => releases.prereleases || !entry.version.pre)
    .filter(({ tag }) => min === undefined || compareVersionTags(tag, min) <= 0)
    .sort((left, right) => compareVersionTags(left.tag, right.tag));

  const select = releases.select;
  if (select === 'all') return parsed.map(({ tag }) => ({ tag, older: [] }));

  const byLine = new Map<string, SelectedRelease>();
  for (const entry of parsed) {
    const line = releaseLine(entry.version, select);
    const kept = byLine.get(line);
    if (kept) kept.older.push(entry.tag);
    else byLine.set(line, { tag: entry.tag, line, older: [] });
  }
  return [...byLine.values()];
}

/** The label a selection gives a line: `{line}.x` under `line`, the tag otherwise. */
function lineLabel(
  releases: DuxtSourceReleases,
  line: string | undefined
): string | undefined {
  const template =
    releases.label ?? (releases.select === 'line' ? '{line}.x' : undefined);
  return template && line ? template.replaceAll('{line}', line) : undefined;
}

/**
 * Add release-discovered tags to explicit refs without giving discovery control
 * over a tag a maintainer has written out by hand.
 */
function resolveReleaseRefs(source: DuxtSource, read: TagReader): DuxtSource {
  const { releases } = source;
  if (!releases) return source;

  if (releases.select === 'all' && releases.label) {
    throw new Error(
      `duxt: releases on ${sourceName(source)} name a \`label\` ` +
        "with `select: 'all'`, which publishes every release on its own and " +
        'has no line to name. Drop the label, or select `line`, `minor` or `major`.'
    );
  }

  const { min } = releases;
  if (min !== undefined && (typeof min !== 'string' || !parseVersionTag(min))) {
    throw new Error(
      `duxt: releases.min on ${sourceName(source)} must be ` +
        'a SemVer version such as "v0.10.0".'
    );
  }

  const selected = releaseTags(
    tagsFor(source, `releases selection "${releases.select}"`, read),
    releases,
    source.tagComponent
  );
  if (!selected.length) {
    throw new Error(
      `duxt: releases selection "${releases.select}" on ` +
        `${sourceName(source)} found no SemVer tags to publish` +
        componentClause(source) +
        (min === undefined ? '.' : ` at or above releases.min "${min}".`)
    );
  }

  // Keep the newest selected stable tag first. `resolveSources` already makes
  // the first ref the default and lets sourceOptions.defaultRef replace that
  // fallback; marking it explicit would make discovery outrank that option.
  const discovered: Exclude<DuxtRef, string>[] = selected.map(
    ({ tag, line }) => {
      const label = lineLabel(releases, line);
      return label ? { tag, label } : { tag };
    }
  );
  const refs: DuxtRef[] = [...discovered];
  const indexByTag = new Map(selected.map(({ tag }, index) => [tag, index]));

  for (const ref of source.refs ?? []) {
    if (refIsTag(ref)) {
      const index = indexByTag.get(refName(ref));
      if (index !== undefined) {
        // What the maintainer wrote wins, field by field: a line's
        // `status: 'deprecated'` keeps the label the selection gave it.
        if (typeof ref === 'object')
          refs[index] = { ...discovered[index], ...ref };
        continue;
      }
    }
    refs.push(ref);
  }

  // Every release of each line, the published one first, for the redirects
  // that send a release's own URL to its line (`modules/redirects.ts`).
  const releaseAliases = Object.fromEntries(
    selected
      .filter(({ line }) => line !== undefined)
      .map(({ tag, older }) => [tag, [tag, ...older]])
  );

  return Object.keys(releaseAliases).length
    ? { ...source, refs, releaseAliases }
    : { ...source, refs };
}

/**
 * The source list with every `latest` replaced by a concrete tag.
 *
 * Called before `resolveSources` by both build-time entry points, so the
 * resolver itself stays pure and testable — it never learns that git exists.
 */
export function resolveLatestRefs(
  sources: DuxtSource[],
  read: TagReader = tagsOf
): DuxtSource[] {
  // Reject local refs before a missing tag can hide the configuration error.
  const discovered = sources.map((source) => resolveReleaseRefs(source, read));
  expandSources(discovered);
  return discovered.map((source) => {
    if (!source.refs?.some(isLatestRef)) return source;

    const tags = tagsFor(source, "refs: ['latest']", read);

    // Restricted only when a component is named: an unrestricted source keeps
    // choosing among every tag, exactly as before component tags existed.
    const newest = newestTag(
      source.tagComponent
        ? versionTags(tags, source.tagComponent).map((entry) => entry.tag)
        : tags
    );

    if (!newest) {
      throw new Error(
        `duxt: refs: ['latest'] on ${sourceName(source)} found ` +
          `no tags to choose from${componentClause(source)}. Name a tag ` +
          'explicitly, or drop the entry.'
      );
    }

    // A release selection may already name the line `latest` falls in —
    // `0.18.x` — and the default version keeps that name rather than
    // switching to the bare tag.
    const discovered = source.refs.find(
      (ref) => !isLatestRef(ref) && refIsTag(ref) && refName(ref) === newest
    );
    const discoveredLabel =
      discovered && typeof discovered === 'object'
        ? discovered.label
        : undefined;

    return {
      ...source,
      refs: source.refs.flatMap((ref) => {
        if (isLatestRef(ref)) {
          return {
            tag: newest,
            // The resolved tag is the switcher's normal label: `latest` says
            // how the source was selected, not which release a reader sees.
            // A caller may still deliberately supply a custom label.
            label:
              (typeof ref === 'object' ? ref.label : undefined) ??
              discoveredLabel,
            // `latest` stops being distinguishable from an ordinary tag after
            // resolution, so settle its source-level default while that fact
            // still exists. An explicit ref or all-refs source status wins.
            status:
              (typeof ref === 'object' ? ref.status : undefined) ??
              source.status ??
              source.statusDefaults?.latest,
            locales: typeof ref === 'object' ? ref.locales : undefined,
            default: typeof ref === 'object' ? ref.default : undefined
          };
        }

        // Keep an older release ready in the declaration, without serving the
        // current release twice. Once a newer tag exists this condition stops
        // matching and the retained release becomes its own edition.
        if (refIsTag(ref) && refName(ref) === newest) return [];

        return ref;
      })
    };
  });
}
