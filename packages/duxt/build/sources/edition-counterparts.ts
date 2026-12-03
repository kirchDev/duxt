/**
 * Counterpart pages across editions (#194): for every page of an edition,
 * where the same page lives in each other edition — or, where it does not,
 * the closest page that does.
 *
 * Resolved at build time, in this order, for a page and a target edition:
 *
 *   1. the page's frontmatter, `editions: { go: 'models' }` — a path inside
 *      the target edition. A target that names no page FAILS THE BUILD: a
 *      declared counterpart that quietly fell back would be the failure
 *      nobody notices.
 *   2. the same path inside the target edition;
 *   3. the nearest parent path that exists there, as for versions;
 *   4. the target edition's `fallback` page, else its start page.
 *
 * One-way: a counterpart declared on A for B says nothing about B's page.
 * The target is always the edition's DEFAULT version: editions keep their own
 * version axes, and `13.x` in PHP means nothing in Go.
 *
 * Plain logic, no Nuxt and no Content, so the tests read it without a build.
 */

/** A page as the parse cache holds it. */
export interface CounterpartPage {
  path: string;
  collection: string;
  file?: string;
  content: Record<string, unknown>;
}

/** The manifest fields the resolution reads. */
export interface CounterpartSource {
  collection: string;
  prefix: string;
  edition?: string;
  version?: string;
  isDefault: boolean;
  locale?: string;
  isDefaultLocale?: boolean;
}

/** One target: where the option goes, and whether it is the same page. */
export interface EditionCounterpart {
  to: string;
  exact: boolean;
}

/** Everything the switcher and the fallback notice need about one page. */
export interface EditionPage {
  edition: string;
  title?: string;
  targets: Record<string, EditionCounterpart>;
}

/**
 * Pages by path, then by locale (`''` on a site without translations).
 * Content gives a page and its translations the SAME path, so the locale is
 * part of the key: two translations may name different counterparts
 * (review of #213).
 */
export type EditionCounterparts = Record<string, Record<string, EditionPage>>;

/** Each edition's own fallback page, a path inside the edition. */
export type EditionFallbacks = Record<string, string | undefined>;

/**
 * The entry for the translation of `path` the reader is served: the first
 * locale of `chain` — the collections `DuxtContentPage` queries, in its order
 * — that has one. The switcher and the notice then describe the page the
 * reader sees, not whichever translation was recorded first (review of #213).
 */
export function counterpartEntry(
  table: EditionCounterparts,
  path: string,
  chain: readonly { locale?: string }[]
): EditionPage | undefined {
  const byLocale = table[path];
  if (!byLocale) return undefined;
  for (const entry of chain) {
    const hit = byLocale[entry.locale ?? ''];
    if (hit) return hit;
  }
  return undefined;
}

/** The page closest to the root: fewest segments, then by name. */
function shallowest(paths: Set<string>): string | undefined {
  const depth = (path: string) => path.split('/').filter(Boolean).length;
  let best: string | undefined;
  let bestDepth = Infinity;
  for (const path of paths) {
    const at = depth(path);
    if (at < bestDepth || (at === bestDepth && path.localeCompare(best!) < 0)) {
      best = path;
      bestDepth = at;
    }
  }
  return best;
}

const join = (root: string, path: string) => {
  const rest = path.replace(/^\/+|\/+$/g, '');
  return rest ? `${root.replace(/\/+$/, '')}/${rest}` : root || '/';
};

export function editionCounterparts(
  pages: readonly CounterpartPage[],
  sources: readonly CounterpartSource[],
  editions: readonly string[],
  fallbacks: EditionFallbacks = {}
): EditionCounterparts {
  const table: EditionCounterparts = {};

  // The start page only where it IS a page: an edition with content and no
  // index has none, and a link there is a 404 that can show no notice. Then
  // its shallowest page — the same for every page landing in that tree, so
  // found once per tree, not once per page (review of #213).
  const starts = new Map<object, string | undefined>();
  const startOf = (tree: { root: string; paths: Set<string> }) => {
    if (!starts.has(tree))
      starts.set(
        tree,
        tree.paths.has(tree.root) ? tree.root : shallowest(tree.paths)
      );
    return starts.get(tree);
  };
  if (editions.length < 2) return table;

  const byCollection = new Map(
    sources.map((source) => [source.collection, source])
  );
  const known = new Set(editions);

  // One tree per edition, version and locale: its root and its paths. A
  // generated section (`/php/api`) is part of its edition's tree, so the
  // root is the shortest prefix among them.
  const key = (edition: string, version: string, locale: string) =>
    `${edition}\0${version}\0${locale}`;
  const trees = new Map<string, { root: string; paths: Set<string> }>();
  for (const source of sources) {
    if (!source.edition || !known.has(source.edition)) continue;
    const id = key(source.edition, source.version ?? '', source.locale ?? '');
    const tree = trees.get(id) ?? { root: source.prefix, paths: new Set() };
    if (source.prefix.length < tree.root.length) tree.root = source.prefix;
    trees.set(id, tree);
  }
  for (const page of pages) {
    const source = byCollection.get(page.collection);
    if (!source?.edition || !known.has(source.edition)) continue;
    trees
      .get(key(source.edition, source.version ?? '', source.locale ?? ''))
      ?.paths.add(page.path);
  }

  // The tree a reader in `locale` lands in: the edition's default version,
  // in that locale where the edition has it, else its default locale.
  const target = (edition: string, locale: string) => {
    const defaults = sources.filter(
      (source) => source.edition === edition && source.isDefault
    );
    const source =
      defaults.find((entry) => (entry.locale ?? '') === locale) ??
      defaults.find((entry) => entry.isDefaultLocale) ??
      defaults[0];
    return source
      ? trees.get(key(edition, source.version ?? '', source.locale ?? ''))
      : undefined;
  };

  for (const page of pages) {
    const source = byCollection.get(page.collection);
    if (!source?.edition || !known.has(source.edition)) continue;
    const own = trees.get(
      key(source.edition, source.version ?? '', source.locale ?? '')
    );
    if (!own) continue;
    const relative =
      page.path === own.root ? '' : page.path.slice(own.root.length);

    const declared = page.content.editions;
    const map =
      declared && typeof declared === 'object' && !Array.isArray(declared)
        ? (declared as Record<string, unknown>)
        : {};
    for (const name of Object.keys(map))
      if (!known.has(name) || name === source.edition)
        throw new Error(
          `duxt: ${page.file ?? page.path} declares a counterpart in ` +
            `\`editions.${name}\`, but "${name}" is ${
              name === source.edition ? 'its own edition' : 'no edition'
            }. Editions: ${editions.join(', ')}.`
        );

    const targets: Record<string, EditionCounterpart> = {};
    for (const edition of editions) {
      if (edition === source.edition) continue;
      const tree = target(edition, source.locale ?? '');
      if (!tree) continue;

      const named = map[edition];
      if (named !== undefined) {
        const to = typeof named === 'string' ? join(tree.root, named) : '';
        if (!to || !tree.paths.has(to))
          throw new Error(
            `duxt: ${page.file ?? page.path} declares \`editions.${edition}: ` +
              `${JSON.stringify(named)}\`, but the ${edition} edition has no ` +
              `page at ${to || 'that path'}.`
          );
        targets[edition] = { to, exact: true };
        continue;
      }

      const same = join(tree.root, relative);
      if (tree.paths.has(same)) {
        targets[edition] = { to: same, exact: true };
        continue;
      }

      const segments = relative.split('/').filter(Boolean);
      let parent: string | undefined;
      while (segments.length > 1 && !parent) {
        segments.pop();
        const candidate = join(tree.root, segments.join('/'));
        if (tree.paths.has(candidate)) parent = candidate;
      }

      const fallback = fallbacks[edition]
        ? join(tree.root, fallbacks[edition]!)
        : undefined;
      if (fallback && !tree.paths.has(fallback))
        throw new Error(
          `duxt: the ${edition} edition's \`fallback\` is ${fallback}, ` +
            'which is no page in that edition.'
        );
      const to = parent ?? fallback ?? startOf(tree);
      if (to) targets[edition] = { to, exact: false };
    }

    (table[page.path] ??= {})[source.locale ?? ''] = {
      edition: source.edition,
      ...(typeof page.content.title === 'string'
        ? { title: page.content.title }
        : {}),
      targets
    };
  }

  return table;
}
