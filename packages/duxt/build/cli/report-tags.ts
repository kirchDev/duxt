import { createHash, randomUUID } from 'node:crypto';
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { dirname, join } from 'node:path';
import type { Nuxt } from '@nuxt/schema';
import {
  contentCacheFile,
  contentCacheIdentity
} from '../content/content-cache';
import { redactRemote } from '../sources/sources-cache';
import { resolveLatestRefs, sourceTagsRead } from '../sources/sources-git';
import {
  compareVersionTags,
  newestTag,
  refIsTag,
  refName,
  type DuxtSource
} from '../sources/sources-resolve';

type Selection = Pick<DuxtSource, 'refs' | 'releaseAliases'>;

interface Receipt {
  /** The source list as the site declares it. */
  sources: string;
  /** The parse cache the run left behind. */
  pages: string;
  /** Every tag of each repository with the object behind it. */
  tags: Record<string, string[]>;
  /** What the run published of them, source by source. */
  selected: Selection[];
}

const receiptFile = (root: string) => join(root, '.data/duxt/source-tags.json');
/** A digest, because a repository URL may carry a credential. */
const digest = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');

/**
 * Record which releases a run published, for `duxt report`.
 *
 * The report runs after the build, minutes later in CI, and reads the pages
 * that build parsed. Asked again then, git may name a release published in
 * between. The report then looks for the parsed pages under the collection
 * names of the next release: the previous line "contains no pages", on a site
 * where nothing is wrong.
 *
 * Written once Content has parsed, and removed before: a run that stops halfway
 * leaves no receipt that speaks for its cache.
 */
export function rememberSourceTags(
  nuxt: Nuxt,
  declared: DuxtSource[],
  resolved: DuxtSource[]
): void {
  const { rootDir } = nuxt.options;
  const file = receiptFile(rootDir);
  const read = sourceTagsRead();
  rmSync(file, { force: true });

  nuxt.hook('ready', () => {
    const pages = contentCacheIdentity(contentCacheFile(rootDir));
    // A second run in this process has asked git anew, and its answer may have
    // reached the collections of this one.
    if (!pages || sourceTagsRead() !== read) return;

    const receipt: Receipt = {
      sources: digest(declared),
      pages,
      tags: Object.fromEntries(
        [...read].map(([repo, { listing = [] }]) => [digest(repo), listing])
      ),
      selected: resolved.map(({ refs, releaseAliases }) => ({
        refs,
        releaseAliases
      }))
    };
    mkdirSync(dirname(file), { recursive: true });
    const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
    writeFileSync(temporary, JSON.stringify(receipt));
    renameSync(temporary, file);
  });
}

const newest = ({ refs = [] }: Selection) =>
  newestTag(refs.filter(refIsTag).map(refName));

/**
 * The releases the pages were parsed from and a warning for each newer one,
 * where that is all that happened since.
 *
 * Undefined in every other case. The receipt has to belong to this source list
 * and these pages, every tag it lists has to name the same object still, and
 * the newest release of a source has to have moved forward.
 */
function publishedSince(
  root: string,
  declared: DuxtSource[],
  now: DuxtSource[]
): { sources: DuxtSource[]; warnings: string[] } | undefined {
  try {
    const receipt = JSON.parse(
      readFileSync(receiptFile(root), 'utf8')
    ) as Receipt;
    if (
      receipt.sources !== digest(declared) ||
      receipt.pages !== contentCacheIdentity(contentCacheFile(root))
    )
      return undefined;

    for (const [repo, { listing }] of sourceTagsRead()) {
      const current = new Set(listing);
      if (!receipt.tags[digest(repo)]!.every((line) => current.has(line)))
        return undefined;
    }

    const warnings = new Set<string>();
    for (const [index, source] of now.entries()) {
      const parsed = receipt.selected[index]!;
      if (JSON.stringify(parsed.refs) === JSON.stringify(source.refs)) continue;

      const from = newest(parsed)!;
      const to = newest(source)!;
      if (compareVersionTags(to, from) >= 0) return undefined;
      warnings.add(
        `${redactRemote(source.repo!)} has published ${to} since this site ` +
          `was built from ${from}. Build the site again to include it.`
      );
    }

    return {
      sources: declared.map((source, index) => ({
        ...source,
        ...receipt.selected[index]
      })),
      warnings: [...warnings]
    };
  } catch {
    // No receipt, or one that makes no sense: it vouches for nothing.
    return undefined;
  }
}

/**
 * The sources to hold the parsed pages against: those git names now, except
 * where only a newer release was published since the parse.
 *
 * Git is asked first, so a repository it cannot read still fails the report.
 */
export function parsedSources(
  root: string,
  declared: DuxtSource[]
): { sources: DuxtSource[]; warnings: string[] } {
  const now = resolveLatestRefs(declared);
  return publishedSince(root, declared, now) ?? { sources: now, warnings: [] };
}
