import type { ContentNavigationItem } from '@nuxt/content';
import type { Ref } from 'vue';

/**
 * What the sidebar shows, in the mode the site chose (`duxt.sidebar`).
 *
 * `groups` and `picker` only apply while the page is inside one of the area's
 * sections. A page outside them — a folder `sections` does not list — keeps
 * the branch it is in, as it always has, and so does a site without
 * `sections`, whose groups are its folders.
 */
export function useDuxtSidebar(
  navigation: Ref<ContentNavigationItem[] | null | undefined>
) {
  const duxt = useDuxtConfig();
  const path = useDuxtPath();
  const { items: branch } = useDuxtSection(navigation);
  const { t } = useI18n();
  const { sections, lookup } = useDuxtSectionRow();
  const { options: editions } = useDuxtEdition();

  const mode = computed(() => duxt.sidebar?.sections ?? 'groups');
  const collapsible = computed(() => duxt.sidebar?.collapsible !== false);

  // A section with a menu is its links: the picker and the groups list what a
  // reader can land on.
  const entries = computed(() => menuLinks(sections.value));
  const current = computed(() => currentSection(entries.value, lookup.value));

  const named = (
    items: ContentNavigationItem[],
    section?: DuxtReadonlySection
  ) =>
    nameOverviews(
      items,
      t('duxt.nav.overview'),
      section && { path: section.to, title: asText(section.label) }
    );

  const groups = computed(() =>
    mode.value === 'groups' && current.value
      ? sidebarGroups(
          navigation.value ?? [],
          entries.value,
          sourceForPath(path.value, duxt.resolvedSources ?? [])?.prefix
        ).map((group) => ({
          ...group,
          items: named(group.items, group.section)
        }))
      : []
  );

  const picker = computed(() =>
    mode.value === 'picker' && current.value && entries.value.length > 1
      ? entries.value
      : []
  );

  // Under a picker the section's name stands above its tree, as a group's does.
  const items = computed(() =>
    named(branch.value, picker.value.length ? current.value : undefined)
  );

  const visible = computed(
    () =>
      groups.value.length > 0 ||
      picker.value.length > 0 ||
      items.value.length > 1 ||
      editions.value.length > 1
  );

  // Search and the version move into the head only where the tree on show has
  // more than one page. With a picker, a single-page section has no tree, and
  // the header keeps both (#195). With groups the tree is the same on each of
  // its pages, also on one a header menu links on its own, so the groups
  // decide and the head does not come and go.
  const controls = computed(
    () =>
      groups.value.length > 1 ||
      groups.value.some(
        (group) => navigationPagePaths(group.items).length > 1
      ) ||
      items.value.length > 1
  );

  // The layer's version at the foot of the column (#239), on unless the site
  // turns it off. Its own switch: the footer's `poweredBy` stays the footer's.
  const poweredBy = computed(() => sidebarShowsVersion(duxt));

  return {
    items,
    groups,
    picker,
    current,
    collapsible,
    visible,
    controls,
    poweredBy
  };
}
