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

  const source = computed(() =>
    sourceForPath(path.value, duxt.resolvedSources ?? [])
  );

  const groups = computed(() =>
    mode.value === 'groups' && current.value
      ? sidebarGroups(
          navigation.value ?? [],
          entries.value,
          source.value?.prefix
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

  const versioned = computed(
    () =>
      versionChoices(duxt.resolvedSources ?? [], source.value, duxt.versions)
        .length > 1
  );

  // Search and the version move into the head only where the page's own tree
  // has more than one page. With a picker, a single-page section has no tree,
  // and the header keeps both (#195). With groups the tree is every section,
  // the same on each of their pages, so the head must not come and go. Where
  // there is a version to pick, that also holds for a single group: a page a
  // header menu links on its own would otherwise lose the picker.
  const controls = computed(
    () =>
      groups.value.length > 1 ||
      items.value.length > 1 ||
      (versioned.value &&
        groups.value.some(
          (group) => navigationPagePaths(group.items).length > 1
        ))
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
