import { sourcesForRoute } from '../../build/sources/sources-resolve';
import {
  counterpartEntry,
  counterpartTarget,
  type EditionPage
} from '../../build/sources/edition-counterparts';
import counterparts from '#build/duxt-edition-counterparts.mjs';

/**
 * The hash a fallback link carries: which page the reader came from, so the
 * page they land on can say that page is missing here and link back (#194).
 * A hash rather than a query: the server never sees it, so the prerendered
 * page stays one file, and the crawler follows the link to the page itself.
 */
export const DUXT_EDITION_FROM = 'edition-from=';

/** One switcher option. */
export interface DuxtEditionOption {
  source: string;
  label: string;
  icon?: string;
  /** Where the option goes, locale prefix and fallback hash included. */
  to: string;
  /** The same page in that edition, rather than the closest one. */
  exact: boolean;
  current: boolean;
}

/**
 * The editions the page being read is available in, and where each one
 * takes the reader — the build's answer, `#build/duxt-edition-counterparts`.
 * No options on a page outside every edition, or on a site with one.
 */
export function useDuxtEdition() {
  const duxt = useDuxtConfig();
  const path = useDuxtPath();
  const localeLink = useDuxtLink();

  const { locale, fallbackLocale } = useI18n();

  // The translation the page at `at` is served in: two translations share a
  // path but may name different counterparts. Walked in the same locale order
  // `DuxtContentPage` queries, so the switcher and the notice describe the
  // page the reader sees (review of #213).
  const chainAt = (at: string) =>
    sourcesForRoute(
      at,
      locale.value,
      duxt.resolvedSources ?? [],
      fallbackLocale.value as string | string[] | undefined
    );

  function entryAt(at: string) {
    if (!counterparts[at]) return undefined;
    return counterpartEntry(counterparts, at, chainAt(at));
  }

  // The destination is served along ITS chain too: an untranslated target
  // edition still has the original's page (review of #213).
  function targetIn(entry: EditionPage, edition: string) {
    const any = Object.values(entry.targets[edition] ?? {})[0];
    return any ? counterpartTarget(entry, edition, chainAt(any.to)) : undefined;
  }

  const page = computed(() => entryAt(path.value));

  const options = computed<DuxtEditionOption[]>(() => {
    const entry = page.value;
    if (!entry) return [];
    return (duxt.editions?.items ?? []).flatMap((item) => {
      const current = item.source === entry.edition;
      const target = current
        ? { to: path.value, exact: true }
        : targetIn(entry, item.source);
      if (!target) return [];
      const to = localeLink(target.to) ?? target.to;
      return [
        {
          source: item.source,
          label: asText(item.label) ?? item.source,
          icon: item.icon,
          to: target.exact
            ? to
            : `${to}#${DUXT_EDITION_FROM}${encodeURIComponent(path.value)}`,
          exact: target.exact,
          current
        }
      ];
    });
  });

  /** The page a reader came from, by its path, as the build knows it. */
  function pageAt(from: string) {
    return entryAt(from);
  }

  function labelOf(source: string) {
    const item = duxt.editions?.items?.find((entry) => entry.source === source);
    return asText(item?.label) ?? source;
  }

  return {
    options,
    current: computed(() => page.value?.edition),
    label: computed(() => asText(duxt.editions?.label)),
    pageAt,
    labelOf
  };
}
