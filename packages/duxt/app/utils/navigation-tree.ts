import type { ContentNavigationItem } from '@nuxt/content';
import { isInside } from './version-paths';

/**
 * The records of a decision log (#265), or `undefined` where the entry is not
 * one. `foldDecisionLogs` takes them out of `children`, which is what every
 * list is drawn from; the breadcrumb, the prerenderer and `::page-cards` still
 * need to know them.
 */
export const recordsOf = (item: ContentNavigationItem) =>
  item.records as ContentNavigationItem[] | undefined;

/** Whether an entry is the one being read: its page, or a record of its log. */
export function isCurrentEntry(
  item: ContentNavigationItem,
  path: string
): boolean {
  return item.path === path || (!!recordsOf(item) && isInside(path, item.path));
}

/** Pages in reading order. An index page takes its folder's position. */
export function flattenedNavigationPages(
  items: ContentNavigationItem[]
): ContentNavigationItem[] {
  const pages = new Map<string, ContentNavigationItem>();

  function visit(
    nodes: ContentNavigationItem[],
    parent?: ContentNavigationItem
  ) {
    for (const item of nodes) {
      if (item.page !== false) {
        const first = pages.get(item.path);
        if (!first || first === parent) pages.set(item.path, item);
      }
      if (item.children?.length) visit(item.children, item);
    }
  }

  visit(items);
  return [...pages.values()];
}

/** Keep a retired index's folder and title for the sidebar and breadcrumbs. */
export function withoutSectionOverviews(
  items: ContentNavigationItem[],
  targets: Record<string, string>,
  localePrefix = ''
): ContentNavigationItem[] {
  return items.flatMap((item) => {
    if (!item.children?.length)
      return targets[localePrefix + item.path] ? [] : [item];
    const children = withoutSectionOverviews(
      item.children,
      targets,
      localePrefix
    );
    if (!children.length) return [];
    return [
      {
        ...item,
        ...(targets[localePrefix + item.path] ? { page: false } : {}),
        children
      }
    ];
  });
}

/** Add a translated index to its folder when the original has only children. */
export function withTranslatedSectionIndexes(
  items: ContentNavigationItem[],
  translated: Map<
    string,
    { title?: string; icon?: string; navigation?: unknown }
  >,
  targets: Record<string, string>,
  localePrefix: string
): ContentNavigationItem[] {
  return items.map((item) => {
    if (!item.children?.length) return item;
    const children = withTranslatedSectionIndexes(
      item.children,
      translated,
      targets,
      localePrefix
    );
    const index = translated.get(item.path);
    if (
      targets[item.path] &&
      !targets[localePrefix + item.path] &&
      index?.title &&
      index.navigation !== false &&
      !children.some((child) => child.path === item.path)
    ) {
      children.unshift({
        path: item.path,
        title: index.title,
        icon: index.icon
      });
      return { ...item, page: undefined, children };
    }
    return { ...item, children };
  });
}

/** Actual pages, including dotted version paths and the records of a log; folder wrappers are not pages. */
export function navigationPagePaths(items: ContentNavigationItem[]): string[] {
  const paths = new Set<string>();
  for (const item of items) {
    if (item.children?.length) {
      for (const path of navigationPagePaths(item.children)) paths.add(path);
    } else if (item.page !== false) {
      paths.add(item.path);
      for (const record of recordsOf(item) ?? []) paths.add(record.path);
    }
  }
  return [...paths];
}

/** Find a node by path, anywhere in the tree. */
export function findByPath(
  items: ContentNavigationItem[],
  path: string
): ContentNavigationItem | undefined {
  for (const item of items) {
    if (item.path === path) return item;

    const inside = item.children?.length
      ? findByPath(item.children, path)
      : undefined;
    if (inside) return inside;
  }

  return undefined;
}

/**
 * The entries a section's sidebar should show.
 *
 * A multi-segment prefix makes Content wrap the tree in intermediate nodes —
 * `/workflows/v0.7.0` gets a `/workflows` node above it — and rendering those
 * gave a collapsible group whose only child was itself. So after picking the
 * section's branch, walk down while there is exactly one node the route is
 * still inside.
 *
 * A PAGE IN NO CONFIGURED SECTION STILL GETS ONE BRANCH, not the whole tree.
 * `sections` is the consumer's reading order, and a tree holds folders it does
 * not list — `99.adr/` is the standing example, an appendix by construction. The
 * fallback used to hand back `tree`, so the sidebar on such a page listed every
 * section and every page under all of them at once, while the page beside it
 * showed one branch. That reads as the sidebar breaking rather than as a page
 * being outside the reading order, and it gets worse the larger the tree is.
 *
 * So the fallback narrows to the branch the route is actually in, and only
 * reaches for the whole tree when the route matches no top-level node at all —
 * a site with no sections configured, where the whole tree IS the branch. A
 * decision log is one entry and no branch, so there it stays among the others.
 */
export function sectionItems(
  tree: ContentNavigationItem[],
  sectionPath: string | undefined,
  routePath: string
): ContentNavigationItem[] {
  const section = sectionPath ? findByPath(tree, sectionPath) : undefined;
  const branch =
    section ??
    // Longest match, so a nested folder wins over the one above it.
    tree
      .filter((node) => node.path && routePath.startsWith(node.path))
      .sort((a, b) => (b.path?.length ?? 0) - (a.path?.length ?? 0))[0];

  let items = branch?.children?.length
    ? branch.children
    : branch && (section || !recordsOf(branch))
      ? [branch]
      : tree;

  while (items.length === 1) {
    const [only] = items;
    if (
      !only?.children?.length ||
      !only.path ||
      !routePath.startsWith(only.path)
    )
      break;

    items = only.children;
  }

  return items;
}

/**
 * The crumbs between the section and the page.
 *
 * Anything at or above the source's own prefix is one of those wrapper nodes,
 * not a page anyone navigates to — it showed up as an extra crumb on a
 * versioned URL that the unversioned one did not have.
 *
 * A `page: false` node on the chain is the same thing one level down: a group
 * that exists to hold pages and has no route of its own — tfplugindocs'
 * `subcategory` groups are the standing example, synthesised from frontmatter
 * with no directory behind them. The walk still goes THROUGH such a node to
 * reach the page; only the returned trail drops it, because `DuxtBreadcrumb`
 * links every crumb but the last and `useDuxtBreadcrumb` emits the same trail
 * as `BreadcrumbList` JSON-LD — so a group left in ships a 404 twice over.
 *
 * A decision record is reached through its log. One the tree does not know, for
 * its own `navigation: false`, still ends the trail at the log.
 */
export function trailBelowPrefix(
  tree: ContentNavigationItem[],
  path: string,
  prefix: string
): ContentNavigationItem[] {
  const found: ContentNavigationItem[] = [];

  const walk = (
    items: ContentNavigationItem[],
    ancestors: ContentNavigationItem[]
  ): boolean => {
    for (const item of items) {
      const chain = [...ancestors, item];

      if (item.path === path) {
        found.push(...chain);
        return true;
      }

      if (item.children?.length && walk(item.children, chain)) return true;

      if (isCurrentEntry(item, path)) {
        const record = recordsOf(item)?.find((entry) => entry.path === path);
        found.push(...chain, ...(record ? [record] : []));
        return true;
      }
    }

    return false;
  };

  walk(tree, []);

  return found.filter(
    (item) => item.page !== false && (item.path?.length ?? 0) > prefix.length
  );
}

/** A group made from frontmatter rather than a folder: `…/__duxt-group-0`. */
const isSynthesisedGroup = (item: ContentNavigationItem) =>
  /\/__duxt-[^/]*$/.test(item.path ?? '');

/**
 * The children a `::page-cards` block draws for a branch.
 *
 * The branch's own index carries the branch's path — Content emits it as a
 * child — and is the page the cards sit on, so it is never a card.
 *
 * A `page: false` group is replaced by its members rather than dropped: the
 * group has no route to link to, but the pages under it are exactly what the
 * reader came for. `flattenedNavigationPages` is not the same thing and cannot
 * stand in — it descends through real folders too, and a card for a folder is
 * the point of a card grid.
 */
export function navigationCardItems(
  branch: ContentNavigationItem | undefined,
  base: string
): ContentNavigationItem[] {
  const expand = (items: ContentNavigationItem[]): ContentNavigationItem[] =>
    items.flatMap((item) => {
      if (item.page !== false) return [item];
      // A REAL FOLDER without an index page (#223) — titled by its
      // `.navigation.yml` — is still one card, as it was with an index: it
      // links to the folder's first page, the one its old URL redirects to.
      // Only a group synthesised from frontmatter, which is no place at all,
      // is replaced by its members.
      if (!isSynthesisedGroup(item)) {
        const first = flattenedNavigationPages(item.children ?? [])[0];
        return first ? [{ ...item, path: first.path, page: undefined }] : [];
      }
      return expand(item.children ?? []);
    });

  // A decision log lists its records when it is asked for its own cards.
  return expand(branch?.children ?? (branch && recordsOf(branch)) ?? []).filter(
    (child) => child.path !== base
  );
}

/**
 * The original's tree, wearing the titles a translation has for it.
 *
 * A translated tree is almost never complete — two pages of forty is the normal
 * state of every documentation project that has ever tried this — and both
 * obvious answers are wrong. Building the sidebar from the TRANSLATION hides
 * every page that has none, although the fallback serves them perfectly well;
 * building it from the ORIGINAL leaves a reader in German looking at an
 * English table of contents.
 *
 * So the structure comes from the original, which is complete by definition,
 * and each node takes the translated title and description where one exists.
 * The sidebar is then always navigable and says, entry by entry, how far the
 * translation has got.
 */
export function overlayTranslations(
  tree: ContentNavigationItem[],
  translated: Map<
    string,
    { title?: string; description?: string; navigationGroup?: string }
  >
): ContentNavigationItem[] {
  return tree.map((item) => {
    const match = item.path ? translated.get(item.path) : undefined;

    return {
      ...item,
      ...(match?.title ? { title: match.title } : {}),
      ...(match?.description ? { description: match.description } : {}),
      ...(match?.navigationGroup
        ? { navigationGroup: match.navigationGroup }
        : {}),
      ...(item.children?.length
        ? { children: overlayTranslations(item.children, translated) }
        : {})
    };
  });
}

/** What a folder is called after its place alone, as Content does it. */
const folderTitle = (path: string) =>
  path
    .split('/')
    .at(-1)!
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(' ');

/**
 * The tree of an original in the Chinese script its reader does not read.
 *
 * A page keeps its title: where nothing translates it, that page is what the
 * reader gets, with a notice. NOTHING ELSE of the original stays. The names of
 * its folders and groups, and what it says about a page, would stand on every
 * other page without one.
 *
 * Applied before anything else reads the tree, so a translation can only add
 * to it. A folder is called after its own page where it has one, and after its
 * path where it has none.
 */
export function withoutOriginalWords(
  items: ContentNavigationItem[]
): ContentNavigationItem[] {
  return items.map((item) => ({
    ...item,
    description: undefined,
    navigationGroup: undefined,
    ...(item.children?.length
      ? {
          title:
            item.children.find((child) => child.path === item.path)?.title ??
            folderTitle(item.path),
          children: withoutOriginalWords(item.children)
        }
      : {})
  }));
}

/** The pages of several languages by path. The first list that has one wins. */
export function translationsByPath<T extends { path: string }>(
  languages: readonly (readonly T[])[]
): Map<string, T> {
  const pages = new Map<string, T>();
  for (const page of languages.flat())
    if (!pages.has(page.path)) pages.set(page.path, page);
  return pages;
}

/**
 * A folder wearing the title of its own index page.
 *
 * Content names a directory node after the DIRECTORY, so `99.adr/` arrives as
 * "Adr" — while the `index.md` inside it, which is the page that node leads to,
 * says "Architecture decisions". The two are the same destination under two
 * names, and the shorter one is a slug rather than a title: the sidebar grouped
 * eight records under "Adr" and the breadcrumb read "Adr › …".
 *
 * It only shows where a folder's name and its index title differ, which is why
 * it went unnoticed — `4.reference/` is "Reference" either way. An abbreviated
 * or hyphenated folder is where it bites, and a consumer's tree is full of
 * those.
 *
 * The index is identified by carrying the FOLDER'S OWN path: Content emits it
 * as a child of the node, not as a sibling. Nothing else in the tree can hold
 * that path, so there is no ambiguity to resolve.
 *
 * Applied to the base tree BEFORE any translation overlay, so a locale that
 * translates the index title carries it up here too.
 */
export function titleFoldersFromIndex(
  items: ContentNavigationItem[]
): ContentNavigationItem[] {
  return items.map((item) => {
    if (!item.children?.length) return item;

    const index = item.children.find((child) => child.path === item.path);

    return {
      ...item,
      ...(index?.title ? { title: index.title } : {}),
      children: titleFoldersFromIndex(item.children)
    };
  });
}

/**
 * A folder wearing what its `.navigation.yml` says (#223).
 *
 * Content's own per-folder file — `title`, `icon` — names a sidebar group that
 * has no index page, which is how a group becomes a plain heading. It WINS over
 * the index page's title (`titleFoldersFromIndex`), because a file that exists
 * only to name the folder is the more deliberate of the two; a folder without
 * one keeps the fallback it always had.
 *
 * Keyed by FOLDER path, so a translation's own file (`de/3.guides/
 * .navigation.yml`) titles the same node in the original's tree that the
 * translated pages overlay — no English heading where a translation has its
 * own.
 */
export function applyFolderMeta(
  items: ContentNavigationItem[],
  meta: Map<string, { title?: string; icon?: string; since?: string }>
): ContentNavigationItem[] {
  if (!meta.size) return items;

  return items.map((item) => {
    const own = item.children?.length ? meta.get(item.path) : undefined;

    return {
      ...item,
      ...(own?.title ? { title: own.title } : {}),
      ...(own?.icon ? { icon: own.icon } : {}),
      ...(own?.since ? { since: own.since } : {}),
      ...(item.children?.length
        ? { children: applyFolderMeta(item.children, meta) }
        : {})
    };
  });
}

/**
 * The icon a navigation entry draws, if any.
 *
 * Three levels, most specific first: the page's own frontmatter, the `pageIcon`
 * of the section it sits in, then `duxt.pageIcon` for the whole site. Absent at
 * every level means no icon, which is the right default — one symbol repeated
 * down a whole sidebar distinguishes nothing.
 *
 * The section is matched by path prefix, longest first, so a section nested
 * under another wins over the one above it. Pure, and separated from the
 * components that call it, because the precedence is the part worth testing —
 * rendering an `<Icon>` is not.
 */
export function resolvePageIcon(
  item: { icon?: unknown; path?: string },
  sections: { to?: string; pageIcon?: string }[] | undefined,
  fallback: string | undefined
): string | undefined {
  if (typeof item.icon === 'string' && item.icon) return item.icon;

  const section = (sections ?? [])
    .filter((entry) => entry.to && item.path?.startsWith(entry.to))
    .sort((a, b) => (b.to?.length ?? 0) - (a.to?.length ?? 0))[0];

  return section?.pageIcon ?? fallback;
}

/**
 * The sidebar of `duxt.sidebar.sections: 'groups'`: every section a group of
 * its own, in the order `sections` lists them, each holding what that
 * section's sidebar would have held on its own.
 *
 * EACH PLACE ONCE (#219). The entries are every link of the row, menus
 * included, and a menu repeats links the row already has — the demo's menus
 * list its pages three times over. So an entry is skipped when another group
 * already renders it: the same link (the first keeps it), or a page another
 * group lists — in whichever order the row names them. A group that is only a
 * link renders nothing below it, so a page under its prefix stays a group of
 * its own: dropping it would leave that page with no link at all.
 *
 * A SECTION THE TREE HAS NO NODE FOR IS A LINK, not a group. The tree is the
 * one the reader's page is in, and an area beside it — a generated reference,
 * a second source nested under the same prefix — has no node there. The row
 * has already dropped every entry the reader's own edition lacks
 * (`sectionsInEdition`), so what is left is a real place, and dropping it left
 * the demo's OpenAPI, Bruno, changelog and Terraform areas unreachable from the
 * sidebar. Such a group has no items; its heading is the link.
 *
 * NEITHER IS ONE ABOVE THE READER'S OWN SOURCE. Content wraps a source at
 * `/demo/openapi` in a bare `/demo` folder, so the tree has a node for the
 * area's overview that holds nothing but the reference. Taken for the
 * overview's group, it swallowed the section being read. `prefix` is where
 * the reader's source starts; a section outside it is another place.
 *
 * NOR IS A SECTION THAT IS ONE PAGE: folding it open showed its own name again.
 */
export function sidebarGroups<T extends { to?: string }>(
  tree: ContentNavigationItem[],
  sections: readonly T[],
  prefix = ''
): { section: T; items: ContentNavigationItem[] }[] {
  type Group = { section: T & { to: string }; items: ContentNavigationItem[] };

  const candidates: Group[] = [];
  for (const section of sections) {
    const to = section.to;
    if (!to || candidates.some((group) => group.section.to === to)) continue;

    const items =
      isInside(to, prefix) && findByPath(tree, to)
        ? sectionItems(tree, to, to)
        : [];
    const onePage =
      items.length === 1 &&
      items[0]!.path === to &&
      !items[0]!.children?.length;

    candidates.push({
      section: section as T & { to: string },
      items: onePage ? [] : items
    });
  }

  // Whether `outer` already draws a link to `inner`'s place. Asked of every
  // other group rather than only the earlier ones: the row may list a page
  // before the section it is in, and the order must not decide what repeats.
  const covers = (outer: Group, inner: Group) =>
    !!findByPath(outer.items, inner.section.to);

  return candidates.filter(
    (group) =>
      !candidates.some((other) => other !== group && covers(other, group))
  );
}

/**
 * A folder's own page, called what it is rather than by the folder's name.
 *
 * A folder takes its name from its `index.md`, or a section is labelled like
 * it, and the page then repeats the heading right below it (#269). Only an
 * exact repetition is renamed: a page with a title of its own keeps it, and so
 * does a decision log, which is the whole section rather than its overview.
 */
export function nameOverviews(
  items: ContentNavigationItem[],
  overview: string,
  heading?: { path?: string; title?: string }
): ContentNavigationItem[] {
  return items.map((item) =>
    item.children?.length
      ? { ...item, children: nameOverviews(item.children, overview, item) }
      : heading &&
          !recordsOf(item) &&
          item.path === heading.path &&
          item.title === heading.title
        ? { ...item, title: overview }
        : item
  );
}
