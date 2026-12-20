import {
  wikiCategorySlug,
  wikiName,
  wikiPage,
  type WikiPage
} from './metadata';

export const WIKI_FIELDS = [
  'path',
  'title',
  'type',
  'links',
  'categories',
  'aliases'
] as const;
/** A Content query boundary; callers bind the request or browser themselves. */
export type WikiReader = (
  collection: string,
  offset: number,
  limit: number
) => Promise<unknown[]>;

/** One metadata read per batch, shared by every link on the requesting page. */
export async function loadWikiPages(
  read: WikiReader,
  collections: string[]
): Promise<WikiPage[]> {
  const pages: WikiPage[] = [];
  for (const collection of new Set(collections)) {
    for (let offset = 0; ; offset += 64) {
      const rows = await read(collection, offset, 64);
      for (const row of rows) {
        const page = wikiPage(row, collection);
        if (page) pages.push(page);
      }
      if (rows.length < 64) break;
    }
  }
  return pages;
}

export interface WikiResolution {
  target: string;
  /** Zero = missing, more than one = ambiguous. Never guess a shared name. */
  pages: WikiPage[];
}

/** A fallback row is visible only where no earlier locale owns its path. */
function visiblePages(pages: WikiPage[]): WikiPage[] {
  const visible = new Map<string, WikiPage>();
  for (const page of pages)
    if (!visible.has(page.path)) visible.set(page.path, page);
  return [...visible.values()];
}

/**
 * The rows a target can resolve to, looked up rather than searched.
 *
 * `wikiMaintenance` resolves every link of every page, and each resolution
 * used to filter every page and normalise its path, title and aliases again —
 * pages × links × pages. A wanted page over duxt.app's documentation took eight
 * seconds to prerender for it. Built once per row list and kept beside it, so
 * the same list asked a thousand times is indexed once; a new list is a new
 * index. Lists are never mutated after they are handed in.
 */
interface TargetIndex {
  order: Map<WikiPage, number>;
  byPath: Map<string, WikiPage[]>;
  byName: Map<string, WikiPage[]>;
}

const targetIndexes = new WeakMap<WikiPage[], TargetIndex>();

function targetIndex(pages: WikiPage[]): TargetIndex {
  const known = targetIndexes.get(pages);
  if (known) return known;

  const index: TargetIndex = {
    order: new Map(),
    byPath: new Map(),
    byName: new Map()
  };
  const add = (map: Map<string, WikiPage[]>, key: string, page: WikiPage) => {
    const list = map.get(key);
    if (list) list.push(page);
    else map.set(key, [page]);
  };
  visiblePages(pages).forEach((page, at) => {
    index.order.set(page, at);
    add(index.byPath, wikiName(page.path), page);
    for (const name of new Set([page.title, ...page.aliases].map(wikiName)))
      add(index.byName, name, page);
  });
  targetIndexes.set(pages, index);
  return index;
}

/** Collections are supplied in locale precedence; lower-priority names fall back. */
export function resolveWikiTargets(
  pages: WikiPage[],
  targets: string[],
  prefix = ''
): WikiResolution[] {
  const index = targetIndex(pages);
  return targets.map((target) => {
    const name = wikiName(target.split('#')[0]!);
    if (!name) return { target, pages: [] };
    const path = name.startsWith('~/')
      ? name.slice(1)
      : prefix &&
          !name.startsWith(`${wikiName(prefix)}/`) &&
          name !== wikiName(prefix)
        ? `${wikiName(prefix)}/${name.replace(/^\//, '')}`
        : `/${name.replace(/^\//, '')}`;
    // By path, and by title or alias where the name is not a path: the same
    // rows the filter over every page matched, in the same order.
    const matched = [
      ...new Set([
        ...(index.byPath.get(path) ?? []),
        ...(!name.startsWith('/') && !name.startsWith('~/')
          ? (index.byName.get(name) ?? [])
          : [])
      ])
    ].sort((a, b) => index.order.get(a)! - index.order.get(b)!);
    const collection = matched[0]?.collection;
    let candidates = matched.filter((page) => page.collection === collection);
    const disambiguations = candidates.filter(
      (page) => page.type === 'disambiguation' && wikiName(page.title) === name
    );
    if (disambiguations.length === 1) candidates = disambiguations;
    return { target, pages: candidates };
  });
}

export function wikiIncoming(
  pages: WikiPage[],
  target: WikiPage,
  prefix = ''
): WikiPage[] {
  pages = visiblePages(pages);
  return pages.filter((page) =>
    page.links.some((link) => {
      if (link.kind === 'markdown' && /^(?:[a-z]+:|\/\/)/i.test(link.target))
        return false;
      const name =
        link.kind === 'markdown' &&
        !link.target.startsWith('/') &&
        !link.target.startsWith('~/')
          ? new URL(link.target, `https://wiki.invalid${page.path}`).pathname
          : link.target;
      const result = resolveWikiTargets(pages, [name], prefix)[0]!;
      return result.pages.length === 1 && result.pages[0]!.path === target.path;
    })
  );
}

export function visibleWikiCategoryNames(pages: WikiPage[]): string[] {
  return visiblePages(pages).flatMap((page) => page.categories);
}

function categoryNames(page: WikiPage): string[] {
  return [
    page.title,
    ...page.aliases,
    decodeURIComponent(page.path.split('/').at(-1)!)
  ];
}

export function generatedWikiCategories(pages: WikiPage[], folder: string) {
  const visible = visiblePages(pages);
  const authoredPaths = new Set<string>();
  const authoredNames = new Set<string>();
  for (const page of visible) {
    const segment = page.path.slice(folder.length + 1);
    if (
      !page.path.startsWith(`${folder}/`) ||
      !segment ||
      segment.includes('/')
    )
      continue;
    authoredPaths.add(decodeURIComponent(segment));
    for (const name of categoryNames(page)) authoredNames.add(wikiName(name));
  }

  const categories = new Map<string, { path: string; title: string }>();
  for (const page of visible) {
    for (const title of page.categories) {
      const slug = wikiCategorySlug(title);
      if (authoredPaths.has(slug) || authoredNames.has(wikiName(title)))
        continue;
      const path = `${folder}/${encodeURIComponent(slug)}`;
      if (!categories.has(path)) categories.set(path, { path, title });
    }
  }
  return [...categories.values()];
}

function categoryPage(pages: WikiPage[], name: string): WikiPage | undefined {
  return pages.find(
    (page) =>
      /\/category\/[^/]+$/.test(page.path) &&
      categoryNames(page).some((value) => wikiName(value) === wikiName(name))
  );
}

export function wikiCategory(pages: WikiPage[], name: string) {
  pages = visiblePages(pages);
  const page = categoryPage(pages, name);
  const identities = new Set(
    [name, ...(page ? categoryNames(page) : [])].map(wikiName)
  );
  const members = pages.filter((entry) =>
    entry.categories.some((category) => identities.has(wikiName(category)))
  );
  return {
    name,
    page,
    parents: page?.categories ?? [],
    members,
    subcategories: members.filter((entry) =>
      /\/category\/[^/]+$/.test(entry.path)
    )
  };
}

/** Category cycles are content findings; callers report them without failing. */
export function wikiCategoryCycles(pages: WikiPage[]): string[][] {
  const cycles: string[][] = [];
  const complete = new Set<string>();
  const visit = (page: WikiPage, stack: WikiPage[]) => {
    const key = `${page.collection}\0${page.path}`;
    const at = stack.findIndex(
      (entry) =>
        entry.collection === page.collection && entry.path === page.path
    );
    if (at !== -1) {
      cycles.push([...stack.slice(at), page].map((entry) => entry.title));
      return;
    }
    if (complete.has(key)) return;
    for (const parent of page.categories) {
      const resolved = categoryPage(
        pages.filter((entry) => entry.collection === page.collection),
        parent
      );
      if (resolved) visit(resolved, [...stack, page]);
    }
    complete.add(key);
  };
  for (const page of pages.filter((entry) =>
    /\/category\/[^/]+$/.test(entry.path)
  ))
    visit(page, []);
  return cycles;
}
