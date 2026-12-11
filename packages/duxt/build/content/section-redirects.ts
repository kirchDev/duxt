import type { ContentNavigationItem } from '@nuxt/content';
import { orderedNavigation } from '../../app/utils/navigation-order';
import { flattenedNavigationPages } from '../../app/utils/navigation-tree';
import { editionRedirectRules } from '../sources/editions';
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
  // Legacy PageCards indexes can have a short introduction above the grid.
  // Headed sections and other blocks are authored content in their own right.
  return (
    (blocks.length <= 2 &&
      cards.test(blocks.at(-1)!) &&
      (blocks.length === 1 || !/^[#>:|`]|^\s*[-*+] /m.test(blocks[0]!))) ||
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
    generated?: unknown;
    isDefaultLocale?: boolean;
  }[],
  editions: readonly string[],
  locales: string[]
): Destinations {
  const targets: Destinations = {};
  const editionPaths = [];
  const served = new Set(pages.map((page) => page.path));
  const byCollection = Map.groupBy(pages, (page) => page.collection);
  const prefixes = new Set(sources.map((source) => source.prefix));

  for (const source of sources) {
    if (source.generated || source.isDefaultLocale === false) continue;
    const bySection = sectionDestinations(
      byCollection.get(source.collection) ?? [],
      source.prefix
    );
    for (const [path, to] of Object.entries(bySection)) {
      if (prefixes.has(path)) continue;
      for (const locale of ['', ...locales]) {
        const lead = locale ? `/${locale}` : '';
        targets[lead + path] = lead + to;
      }
      editionPaths.push({ path, edition: source.edition });
    }
  }
  // The main edition's unprefixed URLs used to include its section roots.
  for (const [path, rule] of Object.entries(
    editionRedirectRules(editionPaths, editions, locales)
  )) {
    const unlocalised = locales.includes(path.split('/')[1]!)
      ? path.slice(path.indexOf('/', 1))
      : path;
    if (!served.has(unlocalised)) targets[path] ??= targets[rule.redirect.to]!;
  }
  return targets;
}
