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
  const { items } = useDuxtSection(navigation);
  const { sections } = useDuxtSectionRow();

  const mode = computed(() => duxt.sidebar?.sections ?? 'picker');
  const collapsible = computed(() => duxt.sidebar?.collapsible !== false);

  // A section with a menu is its links: the picker and the groups list what a
  // reader can land on.
  const entries = computed(() => menuLinks(sections.value));
  const current = computed(() => currentSection(entries.value, path.value));

  const groups = computed(() =>
    mode.value === 'groups' && current.value
      ? sidebarGroups(navigation.value ?? [], entries.value)
      : []
  );

  const picker = computed(() =>
    mode.value === 'picker' && current.value && entries.value.length > 1
      ? entries.value
      : []
  );

  // A tree of one page has nothing to navigate: the column would list the
  // page the reader is on. A picker alone does not earn a sidebar either — on
  // a single-page section the header keeps search and the version, and holds
  // the picker beside them (#195).
  const visible = computed(
    () => groups.value.length > 0 || items.value.length > 1
  );

  return { items, groups, picker, current, collapsible, visible };
}
