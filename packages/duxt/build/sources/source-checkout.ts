import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { defineCollection } from '@nuxt/content';
import { prepareSnapshotSource } from '../prerender/source-snapshot';

type ContentSource = NonNullable<
  ReturnType<typeof defineCollection>['source']
>[number];

function read(file: string): string | undefined {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
}

/** The commit a checkout's files were written from, when git's files say so. */
function checkedOutCommit(cwd: string): string | undefined {
  const head = read(join(cwd, '.git/HEAD'))?.trim();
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

/** The commit Content recorded for a checkout it downloaded. */
function recordedCommit(cwd: string): string | undefined {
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
 * Download a branch again when Content left an older commit's files in place.
 *
 * Content refreshes a moved branch by cloning into the directory it already
 * has. That fetches the new commit, then checks out the LOCAL branch, which
 * still names the old one — and records the new commit as downloaded, so every
 * later build trusts the old files. Only an empty directory gets the new ones.
 *
 * Compared after Content's own `prepare`, so its ref, directory and credentials
 * stay its own, and a cache restored in that state is repaired as well. A tag
 * is left alone: it does not move, and an annotated one records the tag object
 * rather than the commit it points to.
 */
export function refreshMovedBranches(
  collection: ReturnType<typeof defineCollection>
) {
  for (const source of collection.source ?? []) {
    if (source.repository) refreshMovedBranch(source);
  }
}

function refreshMovedBranch(source: ContentSource) {
  const { repository } = source;
  const isTag = typeof repository === 'object' && repository.tag;

  const prepare = source.prepare!;
  source.prepare = (options) =>
    prepareSnapshotSource(source, async () => {
      await prepare(options);
      if (isTag) return;

      const recorded = recordedCommit(source.cwd);
      const checkedOut = checkedOutCommit(source.cwd);
      if (!recorded || !checkedOut || recorded === checkedOut) return;

      rmSync(source.cwd, { recursive: true, force: true });
      await prepare(options);
    });
}
