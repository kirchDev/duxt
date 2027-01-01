import type { ContentNavigationItem } from '@nuxt/content';
import sectionTargets from '#build/duxt-section-targets.mjs';
import { otherChineseScript, titleSources } from '../utils/locale-script';
import { orderedNavigation } from '../utils/navigation-order';
import { oncePerRequest, sharedOnServer } from '../utils/once-per-request';
import {
  isNavigationMeta,
  NAVIGATION_META_LIKE,
  navigationMetaFolder
} from '../../build/content/navigation-meta';

/**
 * Which collections the navigation is being fetched from.
 *
 * `useState`, and neither a module-level ref nor a closure, because the two
 * obvious options each break one half of this:
 *
 *  - A MODULE-LEVEL ref is one variable shared by every request the server has
 *    in flight. With two of them and two awaits in the handler below, one
 *    request could read what another had just written — the server then
 *    rendered one collection's navigation and the browser another, and the
 *    hydration mismatch took the page down with it.
 *  - A CLOSURE is a new function on every call, and Nuxt compares handlers by
 *    reference: several components asking for the same key with a handler each
 *    is NUXT_E3004, after which the first handler wins and the rest are
 *    silently ignored.
 *
 * `useState` is per request and reachable from a handler that stays one stable
 * function, which is what both halves need.
 */
const useNavigationSource = () =>
  useState('duxt-navigation-source', () => ({
    base: 'docs' as DuxtCollectionName,
    /** Whose titles the tree wears, best first. */
    translations: ['docs'] as DuxtCollectionName[],
    /** The tree is from an original in the script its reader does not read. */
    otherScript: false,
    prefix: '',
    localePrefix: '',
    decisionLog: undefined as DuxtDecisionLog | false | undefined
  }));

type NavigationSource = ReturnType<typeof useNavigationSource>['value'];

const sameNavigationSource = (a: NavigationSource, b: NavigationSource) =>
  a.base === b.base &&
  a.translations.join() === b.translations.join() &&
  a.otherScript === b.otherScript &&
  a.prefix === b.prefix &&
  a.localePrefix === b.localePrefix &&
  toRaw(a.decisionLog) === toRaw(b.decisionLog);

/**
 * The tree of the default language, wearing the translated titles.
 *
 * Never the translation's own tree: a partly translated documentation would
 * then lose every page it has not reached yet — pages the fallback serves
 * perfectly well, so hiding them from the sidebar leaves the reader with no way
 * to them at all. Structure from the original, wording from the translation;
 * see `overlayTranslations`.
 *
 * One translation is enough for every reader but one: where the original is in
 * the other Chinese script, a page without a translation is served in the next
 * language of the chain, and its title has to come from there too.
 */
/** `.navigation.yml` rows by the folder they describe. */
function folderMeta(
  rows: { path?: string; title?: string; icon?: string; since?: string }[]
): Map<string, { title?: string; icon?: string; since?: string }> {
  return new Map(
    rows
      .filter((row): row is typeof row & { path: string } =>
        isNavigationMeta(row.path)
      )
      .map((row) => [
        navigationMetaFolder(row.path),
        {
          title: row.title || undefined,
          icon: row.icon || undefined,
          since: row.since || undefined
        }
      ])
  );
}

const handler = async (): Promise<ContentNavigationItem[]> => {
  // Read BEFORE the first await: after it, the route may have moved on — and
  // the Nuxt instance is gone. NOTHING below the first await may call a
  // composable: `useDuxtConfig()` sat under it once, threw E1001 on every
  // request, and the handler's error left every page without a sidebar.
  // `tests/async-data-context.test.ts` holds that line.
  const {
    base,
    translations: languages,
    otherScript,
    prefix,
    localePrefix,
    decisionLog
  } = useNavigationSource().value;
  const app = import.meta.server ? useNuxtApp() : undefined;

  const read = async (): Promise<ContentNavigationItem[]> => {
    const raw = await queryCollectionNavigation(base as DuxtCollectionArg, [
      'icon',
      'description',
      'navigationRank',
      'navigationGroup',
      'since'
    ]);

    // A retired index first: it is no page any more, so it names no folder.
    const tree = otherScript
      ? withoutOriginalWords(
          withoutSectionOverviews(raw, sectionTargets, localePrefix)
        )
      : raw;

    // Before the overlay: a folder's title can come from its index page, and a
    // translated index has to be able to carry that up with it — unless the
    // folder has a `.navigation.yml`, which names it instead (#223).
    const folders = async (collection: string) =>
      folderMeta(
        await queryCollection(collection as DuxtCollectionArg)
          .where('path', 'LIKE', NAVIGATION_META_LIKE)
          .select('path', 'title', 'icon', 'since')
          .all()
      );
    const baseFolders = await folders(base);
    if (otherScript) for (const meta of baseFolders.values()) delete meta.title;
    const named = applyFolderMeta(titleFoldersFromIndex(tree), baseFolders);
    const navigable = (items: ContentNavigationItem[]) =>
      orderedNavigation(
        withoutSectionOverviews(items, sectionTargets, localePrefix)
      );

    // Last, on the finished titles: the log takes its folder's.
    const folded = (items: ContentNavigationItem[]) =>
      foldDecisionLogs(items, decisionLog, prefix);

    if (languages[0] === base) return folded(navigable(named));

    const translated = (await Promise.all(
      languages.map((translation) =>
        queryCollection(translation as DuxtCollectionArg)
          .select(
            'path',
            'title',
            'description',
            'icon',
            'navigation',
            ...((otherScript ? ['navigationGroup'] : []) as never[])
          )
          .all()
      )
    )) as {
      path: string;
      title?: string;
      description?: string;
      icon?: string;
      navigation?: unknown;
      navigationGroup?: string;
    }[][];

    const translations = translationsByPath(
      translated.map((pages) =>
        pages.filter((page) => !isNavigationMeta(page.path))
      )
    );
    const treeWithIndexes = withTranslatedSectionIndexes(
      named,
      translations,
      sectionTargets,
      localePrefix
    );
    // Groups are named and sorted by what the reader sees, so an original they
    // cannot read is translated before it is ordered.
    const overlaid = otherScript
      ? navigable(overlayTranslations(treeWithIndexes, translations))
      : overlayTranslations(navigable(treeWithIndexes), translations);
    return folded(
      // Best language last: each one overwrites what the ones before it named.
      translated.reduceRight(
        (items, pages) => applyFolderMeta(items, folderMeta(pages)),
        applyFolderMeta(titleFoldersFromIndex(overlaid), baseFolders)
      )
    );
  };

  // The layout, the header, the sidebar, the breadcrumb and the page navigation
  // each ask for this tree, and on the server each of them would read it again.
  return app
    ? oncePerRequest(
        app,
        `${base}-${languages.join('+')}-${localePrefix}${otherScript ? '-script' : ''}`,
        read
      )
    : read();
};

/**
 * The navigation tree for the collection serving this route.
 *
 * The key tracks both collections: two sources are two trees and must not share
 * one cache entry, and neither may two languages of one. Without a prefix in the
 * URL an English and a Chinese reader can ask for the same two, and get
 * different trees.
 */
export function useDuxtNavigation() {
  return sharedOnServer(
    useDuxtPath(),
    'navigation',
    duxtNavigation,
    (navigation) => navigation
  );
}

function duxtNavigation() {
  const duxt = useDuxtConfig();
  const {
    collection,
    baseCollection,
    source: served,
    fallbacks
  } = useDuxtCollection();
  const { locale } = useI18n();
  const source = useNavigationSource();
  const localePath = useLocalePath();
  const localePrefix = computed(() => localePath('/').replace(/\/$/, ''));

  const translations = computed(() => {
    const names = titleSources(
      [served.value, ...fallbacks.value].filter((entry) => entry != null),
      locale.value
    ).map((entry) => entry.collection as DuxtCollectionName);
    // The manifest can be absent for a tick after a hot reload.
    return names.length ? names : [collection.value];
  });
  const otherScript = computed(() => {
    // The source the tree is built from, which need not be marked the original.
    const original = [served.value, ...fallbacks.value].find(
      (entry) => entry?.collection === baseCollection.value
    )?.locale;
    return !!original && otherChineseScript(original, locale.value);
  });

  return useAsyncData<ContentNavigationItem[]>(
    () => {
      // Written with the key, not in an effect beside it: Nuxt runs the handler
      // as soon as the key changes, before an effect has caught up, and would
      // store the tree of the previous language under the new key.
      const next = {
        base: baseCollection.value,
        translations: translations.value,
        otherScript: otherScript.value,
        prefix: served.value?.prefix ?? '',
        localePrefix: localePrefix.value,
        decisionLog: duxt.decisionLog
      };
      // Only where it changed: in a server render every write, to whatever ref,
      // makes Vue evaluate every computed again, the ones above included.
      if (import.meta.client || !sameNavigationSource(source.value, next))
        source.value = next;
      return `duxt-navigation-${baseCollection.value}-${translations.value.join('+')}-${localePrefix.value}${otherScript.value ? '-script' : ''}`;
    },
    handler,
    {
      watch: [collection, baseCollection],
      // The prerender's navigation comes from the same fixed collections.
      ...(import.meta.prerender ? { dedupe: 'defer' } : {})
    }
  );
}
