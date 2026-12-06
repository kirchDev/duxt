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
 * That order holds between the editions' DOCS trees. A page of a generated
 * section (an API reference, any `sectionType`) maps to the same
 * section-relative path in the target edition's section of the same slug
 * where that page exists, else to the target's landing — never to a docs page
 * as an exact match. Sections with versions or locales of their own are not
 * reconciled beyond that (maintainer verdict on #194).
 *
 * One-way: a counterpart declared on A for B says nothing about B's page.
 * The target is always the edition's DEFAULT version: editions keep their own
 * version axes, and `13.x` in PHP means nothing in Go.
 *
 * Plain logic, no Nuxt and no Content, so the tests read it without a build.
 */

import { routePrefix } from './sources-resolve';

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
  /** Set on a generated section's collections; its `slug` pairs sections. */
  generated?: { slug: string };
}

/** One target: where the option goes, and whether it is the same page. */
export interface EditionCounterpart {
  to: string;
  exact: boolean;
}

/** A target in one locale tree, with how good a match it is (lower wins). */
export interface RankedCounterpart extends EditionCounterpart {
  rank: number;
}

/** Everything the switcher and the fallback notice need about one page. */
export interface EditionPage {
  edition: string;
  title?: string;
  /** By target edition, then by the locale tree that answers. */
  targets: Record<string, Record<string, RankedCounterpart>>;
}

type Tree = { root: string; paths: Set<string> };
const FALLBACK_RANK = 1000;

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

/**
 * Where an option for `edition` goes for this reader. `chainFor(path)` is the
 * collections the renderer would query AT THAT PATH, in its order — per
 * candidate, because a generated section (`/go/api`) can cover other locales
 * than the edition's docs (review of #213). A candidate counts only where its
 * own locale is in its own path's chain; the best rank wins, then the earlier
 * locale in that chain.
 */
export function counterpartTarget(
  entry: EditionPage,
  edition: string,
  chainFor: (path: string) => readonly { locale?: string }[]
): EditionCounterpart | undefined {
  const byLocale = entry.targets[edition];
  if (!byLocale) return undefined;
  let best: { hit: RankedCounterpart; at: number } | undefined;
  for (const [locale, hit] of Object.entries(byLocale)) {
    const at = chainFor(hit.to).findIndex(
      (link) => (link.locale ?? '') === locale
    );
    if (at < 0) continue;
    if (
      !best ||
      hit.rank < best.hit.rank ||
      (hit.rank === best.hit.rank && at < best.at)
    )
      best = { hit, at };
  }
  return best && { to: best.hit.to, exact: best.hit.exact };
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

const inside = (path: string, prefix: string) =>
  !prefix || prefix === '/' || path === prefix || path.startsWith(`${prefix}/`);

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
  const startOf = (tree: Tree) => {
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

  // Every option targets an edition's DEFAULT version. An edition on its own
  // version axis that names none — `v2`/`v1` where the site's `defaultRef` is
  // PHP's `13.x` — has no tree to target, and skipping it would drop it from
  // the switcher and wave through every declared counterpart into it
  // unchecked (review of #213). So it fails the build instead.
  for (const edition of editions) {
    const served = sources.filter(
      (source) => source.edition === edition && !source.generated
    );
    if (served.length && !served.some((source) => source.isDefault)) {
      const versions = [
        ...new Set(served.map((source) => source.version).filter(Boolean))
      ];
      throw new Error(
        `duxt: the ${edition} edition has no default version` +
          (versions.length ? ` among ${versions.join(', ')}` : '') +
          '. Every edition needs one for the switcher to link to: mark it ' +
          'with `default: true` on that source, or name it in `defaultRef`.'
      );
    }
  }

  // Each edition's root: where its default docs are served — `/php`, never a
  // generated `/php/api` beside them.
  const roots = new Map<string, string>();
  for (const source of sources) {
    if (
      !source.edition ||
      !known.has(source.edition) ||
      !source.isDefault ||
      source.generated
    )
      continue;
    const root = roots.get(source.edition);
    if (root === undefined || source.prefix.length < root.length)
      roots.set(source.edition, source.prefix);
  }

  // One target tree per edition and locale: the pages of the edition's
  // DEFAULT docs, by absolute path. Generated sections are trees of their
  // own, per edition, section slug and locale.
  const key = (edition: string, locale: string) => `${edition}\0${locale}`;
  const sectionKey = (edition: string, slug: string, locale: string) =>
    `${edition}\0${slug}\0${locale}`;
  const trees = new Map<string, Tree>();
  const sectionTrees = new Map<string, Tree>();
  for (const source of sources) {
    if (!source.edition || !source.isDefault) continue;
    if (source.generated) {
      const id = sectionKey(
        source.edition,
        source.generated.slug,
        source.locale ?? ''
      );
      if (!sectionTrees.has(id))
        sectionTrees.set(id, { root: source.prefix, paths: new Set() });
      continue;
    }
    const root = roots.get(source.edition);
    if (root === undefined) continue;
    const id = key(source.edition, source.locale ?? '');
    if (!trees.has(id)) trees.set(id, { root, paths: new Set() });
  }
  // A path is served by the prefix `routePrefix` picks — the renderer's own
  // rule, not a copy of it: the longest DEFAULT-LANGUAGE prefix covering it.
  // A docs page at `/go/api/models` beside a generated `/go/api` is
  // shadowed: the route queries the API collection, which has no such row, so
  // linking there is a 404 (review of #213). A prefix only a translation has
  // shadows nothing — a French-only `/go/v1` leaves the English
  // `/go/v1/models` to `/go`, which serves it (#215). A shadowed page is no
  // candidate, so resolution goes on through the fallback order, and a
  // declared counterpart naming one fails the build.
  const owner = (path: string) => routePrefix(path, sources);

  for (const page of pages) {
    const source = byCollection.get(page.collection);
    if (!source?.edition || !source.isDefault) continue;
    if (owner(page.path) !== source.prefix) continue;
    (source.generated
      ? sectionTrees.get(
          sectionKey(source.edition, source.generated.slug, source.locale ?? '')
        )
      : trees.get(key(source.edition, source.locale ?? ''))
    )?.paths.add(page.path);
  }

  // The trees of an edition's default version, one per locale, that a
  // reader may be served from.
  const targetTrees = (edition: string) =>
    [...trees.entries()]
      .filter(([id]) => id.startsWith(`${edition}\0`))
      .map(
        ([id, tree]) => [id.slice(edition.length + 1), tree] as [string, Tree]
      );

  // Where a docs page sits inside its edition, version stripped: `/install`
  // for `/go/install` and for `/go/v1/install`. An older version is the
  // edition root plus its version segment.
  const relativeOf = (path: string, source: CounterpartSource) => {
    const root = roots.get(source.edition!);
    if (root === undefined || !inside(path, root)) return undefined;
    let base = root;
    if (!source.isDefault) {
      const segment = source.prefix
        .slice(root.length)
        .split('/')
        .filter(Boolean)[0];
      if (segment) base = join(root, segment);
    }
    if (!inside(path, base)) return undefined;
    return path === base ? '' : path.slice(base === '/' ? 0 : base.length);
  };

  // One tree's answer, ranked: the declared counterpart, the same path, the
  // nearest parent (nearer ranks better), the configured fallback, the start.
  const resolveIn = (
    tree: Tree,
    relative: string,
    named: string | undefined,
    configured: string | undefined
  ): RankedCounterpart | undefined => {
    if (named !== undefined) {
      const to = join(tree.root, named);
      if (tree.paths.has(to)) return { to, exact: true, rank: 0 };
    }
    const same = join(tree.root, relative);
    if (tree.paths.has(same)) return { to: same, exact: true, rank: 1 };

    const segments = relative.split('/').filter(Boolean);
    for (let popped = 1; segments.length > 1; popped++) {
      segments.pop();
      const candidate = join(tree.root, segments.join('/'));
      if (tree.paths.has(candidate))
        return { to: candidate, exact: false, rank: 1 + popped };
    }
    if (configured) {
      const to = join(tree.root, configured);
      if (tree.paths.has(to)) return { to, exact: false, rank: FALLBACK_RANK };
    }
    const to = startOf(tree);
    return to ? { to, exact: false, rank: FALLBACK_RANK + 1 } : undefined;
  };

  // A generated section's page: the same section-relative path in the target
  // edition's section of the same slug, exact, where that page exists; else
  // the target's landing. Never a docs page as an exact match.
  const sectionTargets = (
    path: string,
    source: CounterpartSource,
    slug: string
  ) => {
    const relative = inside(path, source.prefix)
      ? path.slice(source.prefix.length)
      : '';
    const targets: Record<string, Record<string, RankedCounterpart>> = {};
    for (const edition of editions) {
      if (edition === source.edition) continue;
      const byLocale: Record<string, RankedCounterpart> = {};
      for (const [id, tree] of sectionTrees) {
        if (!id.startsWith(`${edition}\0${slug}\0`)) continue;
        const to = join(tree.root, relative);
        if (tree.paths.has(to))
          byLocale[id.slice(edition.length + slug.length + 2)] = {
            to,
            exact: true,
            rank: 1
          };
      }
      for (const [locale, tree] of targetTrees(edition)) {
        const to = startOf(tree);
        if (to && !byLocale[locale])
          byLocale[locale] = { to, exact: false, rank: FALLBACK_RANK + 1 };
      }
      if (Object.keys(byLocale).length) targets[edition] = byLocale;
    }
    return targets;
  };

  for (const page of pages) {
    const source = byCollection.get(page.collection);
    if (!source?.edition || !known.has(source.edition)) continue;
    // Only a row the renderer can serve writes the entry the switcher reads
    // at its path. A French-only `/go/v1` claims nothing, so its
    // `/go/v1/models` row is never what a reader sees there: a French reader
    // is served the default version's page, and that page's entry — not the
    // unreachable row's, whose version-relative path is `models` — has to be
    // the one their chain finds (review of #238).
    if (owner(page.path) !== source.prefix) continue;

    if (source.generated) {
      const targets = sectionTargets(page.path, source, source.generated.slug);
      (table[page.path] ??= {})[source.locale ?? ''] = {
        edition: source.edition,
        ...(typeof page.content.title === 'string'
          ? { title: page.content.title }
          : {}),
        targets
      };
      continue;
    }

    const relative = relativeOf(page.path, source);
    if (relative === undefined) continue;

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

    // Resolved in EVERY locale tree of the target edition's default version,
    // not only the reader's: the renderer serves a missing translation from
    // the next locale of its chain, so an English page is a counterpart for a
    // French reader whose Go edition is untranslated (review of #213). Each
    // result carries its rank; the app takes the best along the reader's own
    // chain (`counterpartTarget`).
    const targets: Record<string, Record<string, RankedCounterpart>> = {};
    for (const edition of editions) {
      if (edition === source.edition) continue;
      const usable = targetTrees(edition);
      if (!usable.length) continue;

      const named = map[edition];
      if (
        named !== undefined &&
        (typeof named !== 'string' ||
          !usable.some(([, tree]) => tree.paths.has(join(tree.root, named))))
      )
        throw new Error(
          `duxt: ${page.file ?? page.path} declares \`editions.${edition}: ` +
            `${JSON.stringify(named)}\`, but the ${edition} edition has no ` +
            `page at ${
              typeof named === 'string'
                ? join(usable[0]![1].root, named)
                : 'that path'
            }.`
        );
      const configured = fallbacks[edition];
      if (
        configured &&
        !usable.some(([, tree]) => tree.paths.has(join(tree.root, configured)))
      )
        throw new Error(
          `duxt: the ${edition} edition's \`fallback\` is ` +
            `${join(usable[0]![1].root, configured)}, which is no page in that edition.`
        );

      const byLocale: Record<string, RankedCounterpart> = {};
      for (const [locale, tree] of usable) {
        const found = resolveIn(
          tree,
          relative,
          named as string | undefined,
          configured
        );
        if (found) byLocale[locale] = found;
      }
      if (Object.keys(byLocale).length) targets[edition] = byLocale;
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
