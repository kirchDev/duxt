import type { DuxtFallbackLocale } from '../utils/locale-script';
import sectionTargets from '#build/duxt-section-targets.mjs';
import { ref } from 'vue';
import type { DuxtResolvedSource } from '../../build/sources/sources-resolve';
import {
  editionPool,
  readingEdition,
  searchSources,
  type DuxtSearchSource
} from '../utils/search-scope';
// Imported rather than auto-imported, the same as `searchSources` above: this
// composable is covered by a plain node test, which has no Nuxt globals.
import { asText } from '../utils/duxt-text';
import { searchesLiterally } from '../utils/literal-search';
import { duxtPageSearchable } from '../utils/page-controls';
import { sourceDisplayNames } from '../utils/search-display';
import type { DuxtSearchProvenance } from '../utils/search-display';
import type { DuxtSearchSection } from '@duxt/composables/useFuzzySearch';

/** Hits another edition has for the term, counted rather than listed. */
export interface DuxtSearchElsewhere {
  edition: string;
  label: string;
  count: number;
  /**
   * True when a collection filled the per-collection limit, so `count` is a
   * lower bound ("20+"), not the total.
   */
  capped: boolean;
}

/** A hit, with the source it came out of. */
export interface DuxtSearchHit extends DuxtSearchSection {
  /**
   * Undefined on a site with one source: there is nothing to distinguish.
   *
   * A NAME and the two facts that qualify it, rather than the one string this
   * used to carry. That string was `[repo, version].join(' ')` with the URL
   * prefix behind it as a fallback, so the site's own documentation announced
   * itself as `/` — see `sourceDisplayNames` for the ladder that replaced it.
   */
  source?: DuxtSearchProvenance & { collection: string };
}

/**
 * Search across every source, not just the one being read.
 *
 * A site pulling three repositories had three separate searches, and which one
 * a reader got depended on which page they happened to be standing on. This is
 * the thing the `sources` model makes possible and a single-repository theme
 * cannot do at all.
 *
 * INTERLEAVED, NOT GLOBALLY RANKED. Content ranks each collection separately,
 * and those score spaces are not comparable. The lists are therefore
 * interleaved by position and each hit carries its provenance. The source being
 * read goes first in each round, because a reader searching inside a project
 * usually means that project.
 *
 * ONE VERSION PER ARTEFACT. Searching every version returns each page as many
 * times as there are versions, which buries the answer under its own history.
 * Each docs tree and generated declaration contributes its current or default edition.
 */
export function useDuxtSearch() {
  const duxt = useDuxtConfig();
  const { source } = useDuxtCollection();
  const { locale, fallbackLocale } = useI18n();
  const localePath = useLocalePath();

  const sources = computed(() => duxt.resolvedSources ?? []);

  /**
   * The available collections; only selected editions are initialized.
   *
   * Fixed at setup, deliberately: each one needs its own `useSearchCollection`,
   * and a composable list that grows with the route is not a thing. The
   * manifest is build-time config and does not change while the app is running,
   * so the set is complete from the start; which of them is FIRST still follows
   * the route.
   */
  const searchable = sources.value.length
    ? [
        ...new Map(
          sources.value.map((entry) => [entry.collection, entry])
        ).values()
      ]
    : [];

  const searches = searchable.map((entry) => ({
    entry,
    ...useSearchCollection(
      entry.collection as unknown as Parameters<typeof useSearchCollection>[0],
      {
        // A table is flattened into one string, so its cells run together —
        // `KeyWhat it controlstitleThe name in the navbar…`. Its content is
        // still reachable through the page that holds it.
        ignoredTags: ['table'],
        immediate: false
      }
    )
  }));

  /**
   * The approximate pass, one index per source.
   *
   * It used to run over the collection being read alone, which made a typo
   * quietly narrow the search from every source back to one — the reader who
   * most needed the other repositories searched was the reader who had
   * mistyped. Each index is still built on first use and only on the path FTS
   * could not answer, so a reader who types accurately downloads none of them.
   */
  const approximate = searchable.map((entry) => ({
    entry,
    ...useFuzzySearch(entry.collection as DuxtCollectionName, {
      ignoredTags: ['table'],
      ...duxt.search?.fuzzy
    })
  }));

  const searchOf = ({ collection }: { collection: string }) =>
    searches.find(({ entry }) => entry.collection === collection)!;
  const approximateOf = ({ collection }: { collection: string }) =>
    approximate.find(({ entry }) => entry.collection === collection)!;

  /**
   * The exact pass over one collection: the full-text index, except for a term
   * in a script it cannot split into words. That one is looked up as written
   * first, and the index answers only where the text does not contain it.
   */
  async function exact(
    entry: (typeof searches)[number],
    term: string,
    limit: number
  ): Promise<DuxtSearchSection[]> {
    if (searchesLiterally(term)) {
      const hits = await approximateOf(entry.entry).literal(term, limit);
      if (hits.length) return hits;
    }
    return (await entry.search(term, { limit })) as DuxtSearchSection[];
  }

  /**
   * EDITIONS (#198): on a site that groups alternative sources as editions, a
   * search stays in the edition — and so the version — being read, unless the
   * reader widens it. The PHP and the Go page of one topic are not two
   * answers; the other edition's hits are counted instead, as one line.
   * Without editions `scope` changes nothing.
   */
  const path = useDuxtPath();
  const edition = computed(() => readingEdition(source.value, path.value));
  const editionsOn = (duxt.editions?.items?.length ?? 0) > 1;
  const scope = ref<'edition' | 'all'>('edition');
  const scoped = computed(
    () => editionsOn && Boolean(edition.value) && scope.value === 'edition'
  );

  const select = (
    pool: typeof searchable,
    current: DuxtResolvedSource | undefined
  ) =>
    searchSources(
      pool,
      current,
      locale.value,
      fallbackLocale.value as DuxtFallbackLocale | undefined
    );

  /** Selected editions, ordered by artefact and then preferred language. */
  const active = computed(() =>
    scoped.value
      ? select(
          editionPool(searchable, edition.value, false, source.value?.version),
          source.value
        )
      : select(searchable, source.value)
  );

  /** The other editions' default versions, counted but not listed. */
  const elsewhere = computed(() =>
    scoped.value
      ? select(
          searchable.filter(
            (entry) => entry.edition && entry.edition !== edition.value
          ),
          undefined
        )
      : []
  );

  /**
   * What a collection holds, with its titles, and what it holds back.
   *
   * `all` answers the translation question — which pages this edition has, so a
   * worse language is not offered for one a better language already answers.
   * `excluded` answers a different one: which pages wrote `search: false`, and
   * so belong in no result list at all. Both are read in the one query that was
   * already being made, because the index the FTS and the fuzzy pass search is
   * built from Content's search sections and carries no frontmatter — a page
   * can only be dropped here, by path, after the fact.
   */
  const pagePaths = new Map<
    string,
    Promise<{ all: Map<string, string | undefined>; excluded: Set<string> }>
  >();
  function paths(collection: string) {
    let pending = pagePaths.get(collection);
    if (!pending) {
      pending = queryCollection(collection as DuxtCollectionArg)
        .select('path', 'title', 'search')
        .all()
        .then((pages) => ({
          all: new Map(pages.map((page) => [page.path, page.title])),
          excluded: new Set(
            pages.filter((page) => !duxtPageSearchable(page)).map((p) => p.path)
          )
        }))
        .catch((error) => {
          pagePaths.delete(collection);
          throw error;
        });
      pagePaths.set(collection, pending);
    }
    return pending;
  }

  // A fallback may answer only for a PAGE absent from every better language,
  // even when a heading or the search term exists only in the original.
  //
  // A page that opted out of search is hidden in its OWN edition too, which is
  // the difference between the two halves of this set: one suppresses a
  // duplicate, the other suppresses the page itself.
  async function hiddenPages(wanted: DuxtSearchSource[]) {
    const lead = localePath('/').replace(/\/$/, '');
    return Promise.all(
      wanted.map(async (entry, index) => {
        const preferred = wanted
          .slice(0, index)
          .filter((other) => other.prefix === entry.prefix);
        const [covered, own] = await Promise.all([
          Promise.all(preferred.map((other) => paths(other.collection))),
          paths(entry.collection)
        ]);

        return new Set([
          ...covered.flatMap((pages) => [...pages.all.keys()]),
          ...own.excluded,
          ...[...own.all.keys()].filter((path) => sectionTargets[lead + path])
        ]);
      })
    );
  }

  /** Only worth a badge when there is more than one thing to tell apart. */
  const labelled = computed(
    () => new Set(active.value.map((entry) => entry.prefix)).size > 1
  );

  /**
   * What each collection is CALLED, by collection name.
   *
   * Computed over the whole searchable set once rather than per hit: the
   * collision qualifier needs to see every source at the same time to know
   * whether a name is ambiguous at all.
   */
  const names = computed(() =>
    sourceDisplayNames(searchable, asText(duxt.title) ?? '')
  );

  const provenanceOf = (
    entry: (typeof searchable)[number]
  ): DuxtSearchProvenance => ({
    name: names.value.get(entry.collection) ?? '',
    // The artefact keeps its own label beside the source's name: a reader
    // looking at a hit from a changelog wants to be told it is the changelog,
    // and which project's changelog it is.
    artefact: entry.generated?.label,
    version: entry.version
  });

  const sourceOf = (entry: (typeof searchable)[number]) =>
    labelled.value
      ? { ...provenanceOf(entry), collection: entry.collection }
      : undefined;

  /**
   * One initialisation per collection, shared by every caller (#198). Status
   * alone is not enough: a collection the background summary started is
   * `loading`, and a widened search that skipped it would query an index not
   * built yet and miss that edition. So a caller joins the one in flight. A
   * failed one is forgotten, so the next search retries it.
   */
  const initialising = new Map<string, Promise<void>>();
  async function init(wanted = active.value) {
    await Promise.all(
      wanted
        .map((entry) => searchOf(entry))
        .map((search) => {
          const key = search.entry.collection;
          let pending = initialising.get(key);
          if (!pending) {
            // Content's own `init` resolves at once for a ready collection
            // and joins its own load in flight, so no status is skipped.
            pending = Promise.resolve(search.init()).catch((error) => {
              initialising.delete(key);
              throw error;
            });
            initialising.set(key, pending);
          }
          return pending;
        })
    );
  }

  /**
   * Interleave by rank.
   *
   * Without scores to compare across collections — each database ranks inside
   * itself — position is the only comparable thing there is. Round-robin over
   * the lists gives every source its best hit before any source gets its
   * second. The result preserves each collection's local order without
   * pretending its score is comparable to another collection's.
   */
  function interleave(lists: DuxtSearchHit[][], limit: number) {
    const merged: DuxtSearchHit[] = [];
    const depth = Math.max(0, ...lists.map((list) => list.length));

    for (let rank = 0; rank < depth && merged.length < limit; rank++) {
      for (const list of lists) {
        const hit = list[rank];
        if (hit) merged.push(hit);
        if (merged.length >= limit) break;
      }
    }

    return merged;
  }

  /** Hits in the other editions, per edition, in the site's order. */
  async function countElsewhere(
    term: string,
    limit: number
  ): Promise<DuxtSearchElsewhere[]> {
    const wanted = elsewhere.value;
    if (!wanted.length) return [];
    await init(wanted);
    const lists = await fullText(wanted, term, limit);
    const counts = new Map<string, number>();
    const capped = new Set<string>();
    lists.forEach((list, index) => {
      const slug = wanted[index]!.edition!;
      counts.set(slug, (counts.get(slug) ?? 0) + list.length);
      if (list.length >= limit) capped.add(slug);
    });
    return (duxt.editions?.items ?? []).flatMap((item) => {
      const count = counts.get(item.source) ?? 0;
      return count
        ? [
            {
              edition: item.source,
              label: asText(item.label) ?? item.source,
              count,
              capped: capped.has(item.source)
            }
          ]
        : [];
    });
  }

  async function search(
    term: string,
    limit = 20
  ): Promise<{ hits: DuxtSearchHit[]; approximate: boolean }> {
    if (!term.trim() || limit <= 0) return { hits: [], approximate: false };

    // A widened scope reaches collections the dialog never initialised.
    await init(active.value);
    return searchIn(active.value, term, limit);
  }

  /**
   * The other editions' hits, counted (#198) — asked for SEPARATELY from
   * `search`, so the results of the edition being read never wait on it. A
   * courtesy: an edition that fails or stalls costs the summary line, never
   * the results. Never rejects.
   */
  async function elsewhereFor(
    term: string,
    limit = 20
  ): Promise<DuxtSearchElsewhere[]> {
    if (!term.trim() || limit <= 0) return [];
    return countElsewhere(term, limit).catch(() => []);
  }

  /** The full-text pass over `wanted`, one list per collection. */
  async function fullText(
    wanted: DuxtSearchSource[],
    term: string,
    limit: number
  ) {
    const hidden = await hiddenPages(wanted);
    return Promise.all(
      wanted.map((source, index) =>
        visible(
          source,
          hidden[index]!,
          (requested) => exact(searchOf(source), term, requested),
          limit
        )
      )
    );
  }

  /** The first `limit` hits the reader may be shown out of one collection. */
  async function visible(
    source: DuxtSearchSource,
    hidden: Set<string>,
    query: (requested: number) => Promise<DuxtSearchSection[]>,
    limit: number
  ): Promise<DuxtSearchSection[]> {
    const titles = source.linkOnly && (await paths(source.collection)).all;
    let requested = limit;
    while (true) {
      const hits = await query(requested);
      let shown = hits.filter((hit) => !hidden.has(hit.id.split('#')[0]!));
      if (titles)
        shown = [...new Set(shown.map((hit) => hit.id.split('#')[0]!))].map(
          (id) => ({
            id,
            title: titles.get(id) || id,
            titles: [],
            level: 1,
            content: ''
          })
        );
      if (
        shown.length >= limit ||
        hits.length < requested ||
        (!hidden.size && !titles)
      )
        return shown.slice(0, limit);
      requested *= 2;
    }
  }

  async function searchIn(
    wanted: DuxtSearchSource[],
    term: string,
    limit: number
  ): Promise<{ hits: DuxtSearchHit[]; approximate: boolean }> {
    const hidden = await hiddenPages(wanted);
    const pass = (
      query: (
        source: DuxtSearchSource,
        requested: number
      ) => Promise<DuxtSearchSection[]>
    ) =>
      Promise.all(
        wanted.map(async (source, index) => {
          const hits = await visible(
            source,
            hidden[index]!,
            (requested) => query(source, requested),
            limit
          );
          const from = sourceOf(searchOf(source).entry);
          return hits.map((hit) => ({ ...hit, source: from }));
        })
      );

    const lists = await pass((source, requested) =>
      exact(searchOf(source), term, requested)
    );

    const merged = interleave(lists, limit);
    if (merged.length) return { hits: merged, approximate: false };

    // FTS matches terms and prefixes, not near-misses, so one wrong letter
    // leaves the reader with an empty box. Fuse gets a second look, over the
    // same sources and merged the same way.
    const fuzzy = await pass((source, requested) =>
      approximateOf(source).search(term, requested)
    );

    return { hits: interleave(fuzzy, limit), approximate: true };
  }

  return {
    search,
    /** The other editions' hit counts; empty unless the search is scoped. */
    countElsewhere: elsewhereFor,
    init,
    labelled,
    /** The search's edition scope; `'all'` widens it to every edition. */
    scope,
    /** Whether a scope applies at all: a site with editions, on an edition page. */
    scopable: computed(() => editionsOn && Boolean(edition.value)),
    edition
  };
}
