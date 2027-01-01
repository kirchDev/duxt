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
import {
  resolveLatestRefs,
  sourceName,
  sourceTagsRead,
  tagNames
} from '../sources/sources-git';
import {
  compareVersionTags,
  newestTag,
  refIsTag,
  refName,
  type DuxtSource
} from '../sources/sources-resolve';

interface Receipt {
  /** The source list as the site declares it. */
  sources: string;
  /** What the run made of it: the refs of each source and their redirects. */
  selection: string;
  /** The parse cache the run left behind. */
  pages: string;
  /** Every tag of each repository with the object behind it. */
  tags: Record<string, string[]>;
}

const receiptFile = (root: string) => join(root, '.data/duxt/source-tags.json');
/** A digest, because a repository URL may carry a credential. */
const digest = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');
const selection = (sources: DuxtSource[]) =>
  digest(sources.map(({ refs, releaseAliases }) => [refs, releaseAliases]));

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
      selection: selection(resolved),
      pages,
      tags: Object.fromEntries(
        [...read].map(([repo, { listing = [] }]) => [digest(repo), listing])
      )
    };
    mkdirSync(dirname(file), { recursive: true });
    const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
    writeFileSync(temporary, JSON.stringify(receipt));
    renameSync(temporary, file);
  });
}

const newest = ({ refs = [] }: DuxtSource) =>
  newestTag(refs.filter(refIsTag).map(refName));

/**
 * The releases the pages were parsed from and a warning for each newer one,
 * where that is all that happened since.
 *
 * Undefined in every other case, and the receipt is not taken at its word. It
 * has to belong to this source list and these pages, and every tag it lists has
 * to name the same object still. What the build published is then worked out
 * twice: from those tags, and from the tags there are now without the releases
 * that came after it. Both have to give what the build recorded. So a list that
 * lost a tag vouches for nothing, and neither does one that gained an older
 * release, which would add to a version that is already built.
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

    const tags = sourceTagsRead();
    const recorded = (repo = '.') => receipt.tags[digest(repo)]!;
    for (const [repo, { listing }] of tags) {
      const current = new Set(listing);
      // A tag of the site's own checkout is listed without its object.
      if (repo === '.' || !recorded(repo).every((line) => current.has(line)))
        return undefined;
    }

    const sources = resolveLatestRefs(declared, (repo) => ({
      tags: tagNames(recorded(repo))
    }));
    const withoutNewer = declared.flatMap((source, index) =>
      resolveLatestRefs([source], (repo = '.') => ({
        tags: tags
          .get(repo)!
          .tags.filter(
            (tag) => compareVersionTags(tag, newest(sources[index]!)!) >= 0
          )
      }))
    );
    if (
      selection(sources) !== receipt.selection ||
      selection(withoutNewer) !== receipt.selection
    )
      return undefined;

    const warnings = new Set<string>();
    for (const [index, source] of now.entries()) {
      const from = newest(sources[index]!);
      const to = newest(source);
      if (!from || !to || compareVersionTags(to, from) >= 0) continue;
      warnings.add(
        `${sourceName(source)} has published ${to} since this site ` +
          `was built from ${from}. Build the site again to include it.`
      );
    }
    return { sources, warnings: [...warnings] };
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
