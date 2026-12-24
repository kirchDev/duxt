/**
 * Is the second navbar row showing?
 *
 * Two things need the answer and must not disagree about it: `DuxtSections`,
 * which draws the row only where one of its sections is current — a page
 * outside every section, or a generated section whose entry the site put in the
 * top row instead, would otherwise get the whole row with nothing marked — and
 * the LAYOUTS, whose sticky columns are offset by exactly the header above
 * them. Answered in one place because a mismatch is silent: the row vanishes
 * and the sidebars keep the gap where it used to be.
 */
export function useDuxtSectionRow() {
  const duxt = useDuxtConfig();
  const path = useDuxtPath();
  const { data: navigation } = useDuxtNavigation();

  /**
   * THIS AREA'S ENTRIES, not every entry the site declared — see
   * `sectionsForPath`. A second source has top-level parts of its own, and the
   * row is "the parts of what you are reading" rather than a site index.
   */
  const scoped = computed(() =>
    sectionsForPath(duxt.sections ?? [], duxt.resolvedSources ?? [], path.value)
  );

  /** The decision logs no entry holds, each a section of its own (#265). */
  const logs = computed(() =>
    decisionLogSections(scoped.value, navigation.value)
  );

  /** The path to look the current section up by, see `sectionLookupPath`. */
  const lookup = computed(() =>
    sectionLookupPath(navigation.value, path.value)
  );

  /**
   * AND ONLY THOSE THIS EDITION HAS — see `sectionsInEdition`. Read from the
   * same navigation the sidebar and the header already load, so it costs no
   * query of its own.
   */
  const sections = computed(() => [
    ...sectionsInEdition(
      scoped.value,
      duxt.resolvedSources ?? [],
      path.value,
      navigation.value
    ),
    ...logs.value
  ]);

  // From the unfiltered list: the page being read exists, so its own entry is
  // never one the edition lacks, and the header must not move while the tree
  // is still loading.
  const visible = computed(() =>
    [...scoped.value, ...logs.value].some((section) =>
      menuTargets(section).some((to) => lookup.value.startsWith(to))
    )
  );

  /**
   * How far down the page the header reaches — the navbar, plus the section row
   * where there is one, and the notice pinned above both — as a length the
   * layouts hand down in `--duxt-header-offset`.
   *
   * NAMED FOR WHAT IT MEASURES, not for an umbrella word. What the layer draws
   * around a page is named as the specific thing — the header, the navigation,
   * the aside, the docs shell — and what a page may turn off is a page control,
   * because a name that has to be explained is a name chosen badly.
   * `DuxtLiveWindow`'s `chrome` prop is the one exception, because there it
   * really is a drawn browser bar.
   *
   * A CSS variable rather than a class per case: the sticky columns live in
   * three layouts and in the page's own contents column, and four copies of a
   * pair of arbitrary values is four places to forget one.
   */
  const headerOffset = computed(
    () =>
      `calc(${visible.value ? '6.5rem' : '3.75rem'} + var(--duxt-announcement-height, 0px))`
  );

  return { sections, logs, lookup, visible, headerOffset };
}
