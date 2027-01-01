import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { defineCollection } from '@nuxt/content';
import { tryUseNuxt } from 'nuxt/kit';
import { resolvedContent } from '../prerender/inputs';
import { prepareSnapshotSource } from '../prerender/source-snapshot';

type Collection = ReturnType<typeof defineCollection>;
type ContentSource = NonNullable<Collection['source']>[number];
type Prepare = NonNullable<ContentSource['prepare']>;
type PrepareOptions = Parameters<Prepare>[0];

function read(file: string): string | undefined {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
}

/** What a checkout's files were written from, when git's files say so. */
function checkedOut(cwd: string, tag?: string): string | undefined {
  const head = tag
    ? `ref: refs/tags/${tag}`
    : read(join(cwd, '.git/HEAD'))?.trim();
  if (!head?.startsWith('ref: ')) return head;

  const ref = head.slice('ref: '.length);
  return (
    read(join(cwd, '.git', ref))?.trim() ??
    read(join(cwd, '.git/packed-refs'))
      ?.split('\n')
      .find((line) => line.endsWith(` ${ref}`))
      ?.split(' ')[0]
  );
}

/** What Content recorded for a checkout it downloaded. */
function recordedHash(cwd: string): string | undefined {
  try {
    const { hash } = JSON.parse(
      read(join(cwd, '.content.cache.json')) ?? '{}'
    ) as { hash?: string };
    return hash;
  } catch {
    return undefined;
  }
}

/**
 * Download a branch or a tag again when Content left an older commit's files in
 * place.
 *
 * Content refreshes one that moved by cloning into the directory it already
 * has. That fetches the new commit, then checks out the LOCAL ref, which still
 * names the old one — and records the new object as downloaded, so every later
 * build trusts the old files. Only an empty directory gets the new ones.
 *
 * Compared after Content's own `prepare`, so its ref, directory and credentials
 * stay its own, and a cache restored in that state is repaired as well. A tag
 * is compared with the local tag: an annotated one is an object of its own, and
 * Content records that rather than the commit it points to.
 */
export function refreshMovedBranches(collection: Collection) {
  for (const source of collection.source ?? []) {
    if (source.repository) refreshMovedBranch(source);
  }
}

function refreshMovedBranch(source: ContentSource) {
  const { repository } = source;
  const tag = typeof repository === 'object' ? repository.tag : undefined;

  const prepare = source.prepare!;
  source.prepare = (options) =>
    prepareSnapshotSource(source, async () => {
      await prepare(options);

      const recorded = recordedHash(source.cwd);
      const written = checkedOut(source.cwd, tag);
      if (!recorded || !written || recorded === written) return;

      rmSync(source.cwd, { recursive: true, force: true });
      await prepare(options);
    });
}

/**
 * How many directories are written at the same time.
 *
 * Asking whether a checkout is still current is all waiting, and a third of a
 * download is. Few enough that one host does not see every version at once.
 */
const AT_ONCE = 6;

/**
 * The sources of every collection Content reads, a site's own included.
 *
 * Content merges the collections of all layers by name, so the ones that a
 * site replaces are not among them. Without this list, nothing is prepared
 * ahead and each source downloads in its turn.
 */
function contentSources(): ContentSource[] {
  const nuxt = tryUseNuxt();
  const collections = (nuxt && resolvedContent(nuxt)?.collections) ?? [];
  return collections.flatMap(({ source }) => (source ?? []) as ContentSource[]);
}

/**
 * Prepare every checkout when Content asks for the first, and each only once.
 *
 * Content prepares a source right before it reads it. So a site waits for its
 * versions one after the other, and for each again per language and section.
 * Here the first source waits for all of them together. Nothing is asked
 * before, so `nuxt prepare` stays offline, and nothing is written once Content
 * reads. What fails still fails at the source it belongs to.
 *
 * A directory that a site's own collection reads too keeps Content's order.
 * That source may carry a token the layer's lacks, and a refused clone deletes
 * the `.git` of the checkout.
 *
 * A source learns its directory only when it is asked itself. Content hashes
 * the collection just before, directory included, and its parse cache would
 * miss wherever that path differs, as it does in every split build.
 */
export function prepareTogether<T extends Record<string, Collection>>(
  collections: T,
  used = contentSources
): T {
  const checkouts = new Map<string, Promise<string>>();
  const turns = new Map<
    ContentSource,
    (options: PrepareOptions) => Promise<string>
  >();

  let all: Promise<unknown> | undefined;
  for (const { source: sources } of Object.values(collections)) {
    for (const source of sources ?? []) {
      // Local sources, and the ones left to Content.
      if (!directoryOf(source)) continue;

      const prepare = source.prepare!;
      const repository = JSON.stringify(source.repository);
      const turn = (options: PrepareOptions) => {
        if (!checkouts.has(repository))
          checkouts.set(repository, checkOut(source, prepare, options));
        return checkouts.get(repository)!;
      };
      turns.set(source, turn);
      source.prepare = async (options) => {
        await (all ??= prepareAll(options));
        source.cwd = await turn(options);
      };
    }
  }
  const prepareAll = (options: PrepareOptions) => {
    const waiting = Map.groupBy(used(), directoryOf).values();
    return Promise.all(
      Array.from({ length: AT_ONCE }, async () => {
        for (const sources of waiting) {
          if (!sources.every((source) => turns.has(source))) continue;
          for (const source of sources) {
            // The sources that read it report what fails.
            await turns.get(source)!(options).catch(() => {});
          }
        }
      })
    );
  };

  return collections;
}

/** The directory a source is prepared in, without leaving it on the source. */
async function checkOut(
  source: ContentSource,
  prepare: Prepare,
  options: PrepareOptions
) {
  const { cwd } = source;
  try {
    await prepare(options);
    return source.cwd;
  } finally {
    source.cwd = cwd;
  }
}

/**
 * The directory Content names after a repository and its ref.
 *
 * Only for a plain `host/owner/project`. Content reads longer addresses in ways
 * of its own, a branch in the path for one, so those stay with it. Without the
 * host, which at worst has two directories take turns for nothing.
 */
function directoryOf({ repository }: ContentSource) {
  if (!repository) return;
  const { url, tag, branch }: { url: string; tag?: string; branch?: string } =
    typeof repository === 'object' ? repository : { url: repository };
  const [, owner, project] =
    /^https?:\/\/[^/?#]+\/([\w.-]+)\/([\w.-]+)$/.exec(url) ?? [];
  if (!owner || !project) return;

  // `main` is what Content takes for a source that names no ref.
  const ref = tag ? `tag-${tag}` : (branch ?? 'main');
  return `${owner}-${project.replace(/\.git$/, '')}-${ref}`.toLowerCase();
}
