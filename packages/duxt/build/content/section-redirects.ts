import type { ContentNavigationItem } from '@nuxt/content';
import { orderedNavigation } from '../../app/utils/navigation-order';
import { flattenedNavigationPages } from '../../app/utils/navigation-tree';
import { editionRedirectRules } from '../sources/editions';
import {
  servesChinese,
  type DuxtFallbackLocale
} from '../../app/utils/locale-script';
import { localeChain, sourcesForRoute } from '../sources/sources-resolve';
import type { CachedPage } from './content-cache';
import { stripFrontmatter } from './frontmatter';
import { isNavigationMeta, navigationMetaFolder } from './navigation-meta';

type Destinations = Record<string, string>;

function navigationFields(page?: CachedPage) {
  const { title, navigationRank, navigationGroup, navigation } =
    page?.content ?? {};
  return {
    ...(typeof title === 'string' && title ? { title } : {}),
    ...(typeof navigationRank === 'number' ? { navigationRank } : {}),
    ...(typeof navigationGroup === 'string' ? { navigationGroup } : {}),
    ...(typeof navigation === 'object' && navigation ? navigation : {})
  } as Partial<ContentNavigationItem>;
}

/** A directory index used as a list of its child pages. */
function isOverview(page: CachedPage) {
  const { stem, rawbody } = page.content;
  if (typeof stem !== 'string' || !/(^|\/)(?:\d+\.)?index$/.test(stem))
    return false;
  if (typeof rawbody !== 'string') return false;

  const body = stripFrontmatter(rawbody).trim();
  const blocks = body.split(/\n\s*\n/);
  const cards = /^::page-cards(?:[[{][^\n]*)?\s*\n::$/;
  const links =
    /^(?:\s*[-*+] |\s*\d+\. )\[[^\]]+\]\((?![a-z]+:|\/\/)[^)]+\)\s*$/i;
  // Legacy PageCards indexes can introduce the grid in prose. Sections,
  // code blocks and other components carry content of their own.
  return (
    (cards.test(blocks.at(-1)!) &&
      blocks
        .slice(0, -1)
        .every((block) => !/^(?:[#>:|`]|\s*[-*+] |\s*\d+\. )/m.test(block))) ||
    (body.length > 0 &&
      body
        .split('\n')
        .filter((line) => line.trim())
        .every((line) => links.test(line)))
  );
}

/** Section roots in the base language's navigation order, below one source. */
export function sectionDestinations(
  pages: CachedPage[],
  prefix: string
): Destinations {
  const meta = new Map(
    pages
      .filter((page) => isNavigationMeta(page.path))
      .map((page) => [navigationMetaFolder(page.path), page])
  );
  const byPath = new Map(pages.map((page) => [page.path, page]));
  const rows = pages
    .filter(
      (page) =>
        !isNavigationMeta(page.path) && page.path.startsWith(`${prefix}/`)
    )
    // Content orders by stem (including the numeric prefixes), not public path.
    .sort((a, b) => {
      const first = String(a.content.stem ?? a.file);
      const second = String(b.content.stem ?? b.file);
      return first < second ? -1 : first > second ? 1 : 0;
    });

  const parentsOf = (path: string) => {
    const parents: string[] = [];
    for (
      let folder = path.slice(0, path.lastIndexOf('/'));
      folder.length > prefix.length;
      folder = folder.slice(0, folder.lastIndexOf('/'))
    )
      parents.unshift(folder);
    return parents;
  };
  const visible = rows.filter(
    (page) =>
      page.path !== '/' &&
      page.path !== prefix &&
      page.content.navigation !== false &&
      ![...parentsOf(page.path), page.path].some(
        (folder) => meta.get(folder)?.content.navigation === false
      )
  );
  const directoryPaths = new Set(
    visible.flatMap((page) => parentsOf(page.path))
  );
  const folders = new Map<string, ContentNavigationItem[]>();
  for (const page of visible) {
    // Insert folders and pages together so they stay interleaved by stem.
    const parent = page.path.slice(0, page.path.lastIndexOf('/'));
    const paths = directoryPaths.has(page.path)
      ? [...parentsOf(page.path), page.path]
      : parentsOf(page.path);
    for (const folder of paths) {
      if (folders.has(folder)) continue;
      const children: ContentNavigationItem[] = [];
      folders.set(folder, children);
      const parent = folder.slice(0, folder.lastIndexOf('/'));
      const index = byPath.get(folder);
      folders.get(parent)?.push({
        title: folder.split('/').at(-1)!,
        ...navigationFields(index),
        ...navigationFields(meta.get(folder)),
        path: folder,
        page:
          !index || isOverview(index) || index.content.navigation === false
            ? false
            : undefined,
        children
      });
    }
    if (!directoryPaths.has(page.path)) {
      folders.get(parent)?.push({
        title: page.path,
        ...navigationFields(page),
        path: page.path
      });
    }
  }

  const targets: Destinations = {};
  for (const [path, children] of folders) {
    const index = byPath.get(path);
    if (index && !isOverview(index)) continue;
    const [first] = flattenedNavigationPages(orderedNavigation(children));
    if (first) targets[path] = first.path;
  }
  return targets;
}

export function sectionRedirects(
  pages: CachedPage[],
  sources: readonly {
    collection: string;
    prefix: string;
    edition?: string;
    locale?: string;
    generated?: unknown;
    isDefaultLocale?: boolean;
  }[],
  editions: readonly string[],
  locales: string[],
  defaultLocale?: string,
  fallbackLocale?: DuxtFallbackLocale
): Destinations {
  const targets: Destinations = {};
  const editionPaths = [];
  const served = new Set(pages.map((page) => page.path));
  const byCollection = Map.groupBy(pages, (page) => page.collection);
  const prefixes = new Set(sources.map((source) => source.prefix));

  const byPrefix = Map.groupBy(sources, (source) => source.prefix);
  const chinese = servesChinese([...locales, defaultLocale ?? '']);
  for (const source of sources) {
    if (source.generated || source.isDefaultLocale === false) continue;
    const translations = new Map(
      (byPrefix.get(source.prefix) ?? [])
        .filter(
          (entry) =>
            !entry.generated && entry.isDefaultLocale === false && entry.locale
        )
        .map((entry) => [entry.locale, entry.collection])
    );
    const originals = new Map(
      (byCollection.get(source.collection) ?? []).map((page) => [
        page.path,
        page
      ])
    );
    const computed = new Map<string, Destinations>();
    for (const locale of ['', ...locales]) {
      const reader = locale || defaultLocale;
      // Best first. A site that serves Chinese asks exactly what the page asks.
      // The others put every translation before the original, as they always did.
      const chain = chinese
        ? sourcesForRoute(
            source.prefix || '/',
            reader,
            (byPrefix.get(source.prefix) ?? [])
              .filter((entry) => !entry.generated)
              .map((entry) => ({
                ...entry,
                isDefaultLocale: entry.isDefaultLocale !== false
              })),
            fallbackLocale
          ).map((entry) => entry.collection)
        : [
            ...localeChain(
              reader,
              [...translations.keys()],
              fallbackLocale
            ).flatMap((code) => translations.get(code) ?? []),
            source.collection
          ];
      const key = chain.join(',');
      let bySection = computed.get(key);
      if (!bySection) {
        const pages = new Map<string, CachedPage>();
        for (const collection of [...chain].reverse()) {
          for (const page of byCollection.get(collection) ?? []) {
            const previous = pages.get(page.path);
            pages.set(
              page.path,
              // The original orders the pages it has.
              previous && collection !== source.collection
                ? {
                    ...page,
                    content: {
                      ...page.content,
                      stem: (originals.get(page.path) ?? previous).content.stem
                    }
                  }
                : page
            );
          }
        }
        bySection = sectionDestinations([...pages.values()], source.prefix);
        computed.set(key, bySection);
      }
      const lead = locale ? `/${locale}` : '';
      for (const [path, to] of Object.entries(bySection)) {
        if (prefixes.has(path)) continue;
        targets[lead + path] = lead + to;
        editionPaths.push({ path, edition: source.edition });
      }
    }
  }
  // The main edition's unprefixed URLs used to include its section roots.
  for (const [path, rule] of Object.entries(
    editionRedirectRules(editionPaths, editions, locales)
  )) {
    const unlocalised = locales.includes(path.split('/')[1]!)
      ? path.slice(path.indexOf('/', 1))
      : path;
    const target = targets[rule.redirect.to];
    if (target && !served.has(unlocalised)) targets[path] ??= target;
  }
  return targets;
}
