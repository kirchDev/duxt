import type { ContentNavigationItem } from '@nuxt/content';
import { menuTargets } from './navigation-menu';
import {
  findByPath,
  flattenedNavigationPages,
  recordsOf
} from './navigation-tree';
import { isInside } from './version-paths';

/** `99.adr`, `/adr/` and `adr` name the same folder. */
const folderPath = (folder: string) =>
  folder
    .split('/')
    .filter(Boolean)
    .map((segment) => `/${segment.replace(/^\d+\./, '')}`)
    .join('');

/**
 * The page a folder's log is: its `index.md`, or the only page it lists, as long
 * as that is no record itself (`0001-…`). Records with `navigation: false` beside
 * a page that links them are a log under another name.
 */
function logPage({ path, children = [] }: ContentNavigationItem) {
  const index = children.find((child) => child.path === path);
  const [only] = children;

  return (
    index ??
    (children.length === 1 &&
    !only!.children?.length &&
    !/\/\d[^/]*$/.test(only!.path)
      ? only
      : undefined)
  );
}

/**
 * The tree with every decision log folded into one entry, inside the section
 * the site chose for it.
 *
 * `prefix` is where the tree's source starts. Only a folder BELOW it counts: a
 * source that is nothing but records would otherwise lose its whole sidebar.
 * A folder without a page for its log keeps its list, and so does a tree without
 * the chosen section.
 */
export function foldDecisionLogs(
  tree: ContentNavigationItem[],
  settings: DuxtDecisionLog | false | undefined,
  prefix = ''
): ContentNavigationItem[] {
  const folder = settings && folderPath(settings.folder ?? 'adr');
  if (!folder) return tree;

  const logs: ContentNavigationItem[] = [];
  const fold = (items: ContentNavigationItem[]): ContentNavigationItem[] =>
    items.map((item) => {
      if (!item.children?.length) return item;

      const index = logPage(item);
      if (
        !index ||
        !isInside(item.path, prefix) ||
        !item.path.slice(prefix.length).endsWith(folder)
      )
        return { ...item, children: fold(item.children) };

      const records = new Map(
        flattenedNavigationPages(item.children)
          .filter((page) => page.path !== item.path)
          .map((page) => [page.path, page])
      );
      const log: ContentNavigationItem = {
        ...index,
        path: item.path,
        title: item.title,
        icon: item.icon ?? index.icon,
        records: [...records.values()]
      };
      logs.push(log);
      return log;
    });

  const folded = fold(tree);
  const section = folderPath(settings.section ?? '');

  return section
    ? logs.reduce((items, log) => moveLog(items, log, prefix + section), folded)
    : folded;
}

/** The log as the last entry of the folder — or the page — at `to`. */
function moveLog(
  tree: ContentNavigationItem[],
  log: ContentNavigationItem,
  to: string
): ContentNavigationItem[] {
  if (isInside(log.path, to) || isInside(to, log.path) || !findByPath(tree, to))
    return tree;

  const walk = (items: ContentNavigationItem[]): ContentNavigationItem[] =>
    items.flatMap((item) => {
      if (item === log) return [];
      if (item.path === to)
        return [{ ...item, children: [...(item.children ?? [item]), log] }];
      if (!item.children?.length) return [item];

      const children = walk(item.children);
      // A folder that held nothing but the log has nothing left to open.
      return children.length ? [{ ...item, children }] : [];
    });

  return walk(tree);
}

/** Every log of a tree, with the folder holding it. */
function logsOf(
  items: readonly ContentNavigationItem[],
  parent?: ContentNavigationItem
): { log: ContentNavigationItem; parent?: ContentNavigationItem }[] {
  return items.flatMap((item) =>
    recordsOf(item)
      ? [{ log: item, parent }]
      : logsOf(item.children ?? [], item)
  );
}

const isMoved = (log: ContentNavigationItem, parent?: ContentNavigationItem) =>
  !!parent && !isInside(log.path, parent.path);

/**
 * The path that says which section a page is in: its own, except for a log the
 * site placed in another section, whose URL says nothing about that section.
 */
export function sectionLookupPath(
  tree: readonly ContentNavigationItem[] | null | undefined,
  path: string
): string {
  const home = logsOf(tree ?? []).find(
    ({ log, parent }) => isMoved(log, parent) && isInside(path, log.path)
  );

  return home?.parent?.path ?? path;
}

/**
 * A section for every log none of the site's sections holds: a log is a
 * section of its own unless the site says otherwise. A site without sections
 * gets none, because its sidebar is the tree, log included.
 */
export function decisionLogSections(
  sections: readonly DuxtReadonlySection[],
  tree: readonly ContentNavigationItem[] | null | undefined
): DuxtSection[] {
  if (!sections.length) return [];

  return logsOf(tree ?? [])
    .filter(
      ({ log, parent }) =>
        !isMoved(log, parent) &&
        !sections.some((section) =>
          menuTargets(section).some((to) => isInside(log.path, to))
        )
    )
    .map(({ log }) => ({
      label: log.title,
      to: log.path,
      icon: typeof log.icon === 'string' ? log.icon : undefined
    }));
}
