import { sourcesForRoute } from '@kirchdev/duxt/sources-resolve';
import { otherChineseScript } from './chinese-script';
import { wikiName, type WikiPage } from './metadata';
import { wikiLinkScope, type WikiLinkContext } from './wikilink-resolution';
import { collectionWantedRoute } from './wanted-routes';
import { wikiMaintenance, wikiPageKey } from './wiki-maintenance';

/** Qualified incoming edges can originate in any published Wiki edition. */
export function wikiOriginCollections(context: WikiLinkContext): string[] {
  const prefixes = new Set(
    context.sources
      .filter((source) => source.pageType === 'article')
      .map((source) => source.prefix)
  );
  return [
    ...new Set(
      [...prefixes].flatMap((prefix) =>
        sourcesForRoute(
          prefix || '/',
          context.locale,
          context.sources,
          context.fallbackLocale
        ).map((source) => source.collection)
      )
    )
  ];
}

/**
 * The wanted pages a reader is offered by name.
 *
 * Nobody wrote such a page, so its name is only the text of whoever links it.
 * Where those are all originals in the other Chinese script, the name is theirs
 * alone. The link on such an original still finds its entry.
 */
export function listedWantedPages<
  T extends { linkers: Pick<WikiPage, 'collection'>[] }
>(wanted: readonly T[], context: WikiLinkContext): T[] {
  const foreign = new Set(
    context.sources
      .filter((source) => otherChineseScript(source.locale, context.locale))
      .map((source) => source.collection)
  );
  return wanted.filter((entry) =>
    entry.linkers.some((page) => !foreign.has(page.collection))
  );
}

function visible(pages: WikiPage[], collections: string[]): WikiPage[] {
  const rows = new Map<string, WikiPage>();
  for (const collection of collections)
    for (const page of pages.filter((page) => page.collection === collection))
      if (!rows.has(page.path)) rows.set(page.path, page);
  return [...rows.values()];
}

/** Preserve local scope; foreign rows contribute only their explicit edges here. */
export function wikiViewerMaintenance(
  pages: WikiPage[],
  context: WikiLinkContext
) {
  // The versions the reader gets, not the ones the page on screen links to: it
  // can be an original in a language every other page has been translated from.
  const own = visible(
    pages,
    [
      ...sourcesForRoute(
        context.source.prefix || '/',
        context.locale ?? context.source.locale,
        context.sources,
        context.fallbackLocale
      ),
      context.source
    ].map((source) => source.collection)
  );
  const keys = new Set(own.map(wikiPageKey));
  const foreign = visible(pages, wikiOriginCollections(context))
    .filter((page) => !keys.has(wikiPageKey(page)))
    .flatMap((page) => {
      const source = context.sources.find(
        (source) => source.collection === page.collection
      )!;
      const links = page.links.filter((link) => {
        if (!link.target.startsWith('~/')) return false;
        if (
          link.kind === 'wiki' &&
          !['article', 'category', 'disambiguation'].includes(
            page.type ?? source.pageType ?? 'docs'
          )
        )
          return false;
        return (
          wikiLinkScope(link.target, { ...context, source }).source.prefix ===
          context.source.prefix
        );
      });
      return links.length ? [{ ...page, links }] : [];
    });
  const findings = wikiMaintenance(
    pages,
    context.sources,
    [...own, ...foreign],
    context.fallbackLocale,
    context.locale
  );
  const wanted = new Map<string, (typeof findings.wanted)[number]>();
  for (const entry of findings.wanted) {
    if (
      entry.href.split('?')[0] !== collectionWantedRoute(context.source.prefix)
    )
      continue;
    const key = wikiName(entry.title);
    const previous = wanted.get(key);
    if (!previous) wanted.set(key, { ...entry, linkers: [...entry.linkers] });
    else
      for (const linker of entry.linkers)
        if (
          !previous.linkers.some(
            (page) => wikiPageKey(page) === wikiPageKey(linker)
          )
        )
          previous.linkers.push(linker);
  }
  return {
    ...findings,
    wanted: [...wanted.values()],
    orphaned: findings.orphaned.filter((page) => keys.has(wikiPageKey(page))),
    deadEnds: findings.deadEnds.filter((page) => keys.has(wikiPageKey(page))),
    uncategorized: findings.uncategorized.filter((page) =>
      keys.has(wikiPageKey(page))
    )
  };
}
