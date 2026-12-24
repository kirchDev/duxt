import redirectTables from '#duxt/redirects';
import { queryCollection } from '@nuxt/content/nitro';
import type { H3Event } from 'h3';
import {
  sourcesForRoute,
  type DuxtResolvedSource
} from '../../build/sources/sources-resolve';
import { duxtPageSearchable } from '../../app/utils/page-controls';
import { servesChinese } from '../../app/utils/locale-script';
import { duxtMarkdownPath } from '../../app/utils/locale-path';
import { isNavigationMeta } from '../../build/content/navigation-meta';
import {
  duxtLinkOnly,
  duxtLocaleSetup,
  duxtPublicPath,
  duxtRetiredPath,
  type DuxtLocaleSetup
} from './mcp-docs';

/**
 * The public URLs of a set of pages, each with the collection row it serves.
 *
 * One page is public once per locale that serves it — translated, or the
 * original through the fallback chain the HTML follows — and where its URL
 * lands depends on the locale strategy. `rows` reads one collection.
 */
export async function duxtPublicPages<Row extends { path?: string }>(
  setup: DuxtLocaleSetup,
  sources: DuxtResolvedSource[],
  pool: DuxtResolvedSource[],
  rows: (collection: string) => Promise<Row[]>
) {
  const { codes, defaultLocale, strategy, fallbackLocale } = setup;
  const locales =
    strategy === 'no_prefix' || !codes.length ? [defaultLocale] : codes;
  const collections = sources.length
    ? [...new Set(pool.map((source) => source.collection))]
    : ['docs'];
  const entries = await Promise.all(
    collections.map(async (name) => [name, await rows(name)] as const)
  );
  const pagesByCollection = new Map(
    entries.map(([name, pages]) => [
      name,
      new Map(
        pages.filter((page) => page.path).map((page) => [page.path, page])
      )
    ])
  );
  const paths = new Set(
    entries.flatMap(([, pages]) =>
      pages.map((page) => page.path).filter(Boolean)
    )
  ) as Set<string>;
  type PublicPage = Row & {
    path: string;
    duxtSource?: DuxtResolvedSource;
    contentPath: string;
    duxtLocale?: string;
  };
  const result = new Map<string, PublicPage>();

  for (const locale of locales) {
    for (const path of paths) {
      const chain = sources.length
        ? sourcesForRoute(path, locale, pool, fallbackLocale).map(
            (source) => source.collection
          )
        : ['docs'];
      const name = chain.find((name) => pagesByCollection.get(name)?.has(path));
      const page = name && pagesByCollection.get(name)?.get(path);
      if (!page) continue;
      const publicPath = duxtPublicPath(path, locale, setup);
      if (redirectTables.sectionTargets[publicPath]) continue;
      const provenance = {
        duxtSource: sources.find((source) => source.collection === name),
        contentPath: path,
        duxtLocale: locale
      };
      result.set(publicPath, { ...page, path: publicPath, ...provenance });
      if (
        strategy === 'prefix_and_default' &&
        locale === defaultLocale &&
        !redirectTables.sectionTargets[path]
      )
        result.set(path, { ...page, path, ...provenance });
    }
  }
  return [...result.values()].sort((a, b) => a.path.localeCompare(b.path));
}

function collectionQuery(event: H3Event, name: string) {
  return queryCollection(event, name as Parameters<typeof queryCollection>[1]);
}

/** Record body availability without loading the Markdown into memory. */
async function withMarkdownAvailability<Row extends { path: string }>(
  event: H3Event,
  name: string,
  rows: Promise<Row[]>
) {
  const [pages, written] = await Promise.all([
    rows,
    collectionQuery(event, name).select('path').where('rawbody', '<>', '').all()
  ]);
  const paths = new Set(written.map((page) => page.path));
  return pages.map((page) => ({ ...page, markdown: paths.has(page.path) }));
}

/** Enumerate public pages, selecting the same collection chain as HTML. */
export async function llmsPages(
  event: H3Event,
  sources: DuxtResolvedSource[] = [],
  includeRawbody = false
) {
  const fields = ['path', 'title', 'description', 'search'] as const;
  const setup = duxtLocaleSetup(event);
  // A hidden translation hides the page. Dropped before the version is chosen,
  // it would hand its reader the original instead.
  const chosenFirst = servesChinese(setup.codes);
  const pages = await duxtPublicPages(
    setup,
    sources,
    // llms.txt is a map of the documentation a reader should start with. Older
    // versions stay published at their own URLs, but making an agent choose
    // between them repeats a decision the source manifest has already made.
    sources.filter((source) => source.isDefault),
    async (name) => {
      const query = collectionQuery(event, name);
      if (includeRawbody)
        return (await query.select(...fields, 'rawbody', 'type').all()).filter(
          (page) => chosenFirst || duxtPageSearchable(page)
        );
      return withMarkdownAvailability(
        event,
        name,
        query.select(...fields).all()
      );
    }
  );
  if (includeRawbody) return pages.filter(duxtPageSearchable);

  // An empty translation serves HTML and shadows the original's Markdown.
  return pages
    .filter(
      (page) => 'markdown' in page && page.markdown && duxtPageSearchable(page)
    )
    .map((page) =>
      duxtLinkOnly(page.duxtSource, page.duxtLocale)
        ? { ...page, description: undefined }
        : page
    );
}

/**
 * Every URL that answers with a page's Markdown, as `raw-markdown.ts` serves
 * them: each version, each locale, and a `search: false` page too — hidden
 * from the indexes, still readable at its own URL.
 */
export async function duxtMarkdownPaths(
  event: H3Event,
  sources: DuxtResolvedSource[] = []
): Promise<string[]> {
  const setup = duxtLocaleSetup(event);
  const pages = await duxtPublicPages(
    // A page names its reader here where its own URL does not (`duxtReaderPath`).
    setup.strategy === 'no_prefix' && servesChinese(setup.codes)
      ? { ...setup, strategy: 'prefix_except_default' }
      : setup,
    sources,
    sources,
    (name) =>
      withMarkdownAvailability(
        event,
        name,
        collectionQuery(event, name).select('path').all()
      )
  );
  return pages
    .filter(
      (page) =>
        page.markdown &&
        !isNavigationMeta(page.contentPath) &&
        !duxtRetiredPath(page.contentPath, page.duxtLocale, setup)
    )
    .map((page) => duxtMarkdownPath(page.path));
}
