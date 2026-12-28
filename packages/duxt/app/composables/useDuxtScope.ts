import type { ContentNavigationItem } from '@nuxt/content';

/** Whether a path is an entry of the tree or lies inside one. */
const holdsPath = (items: ContentNavigationItem[], path: string): boolean =>
  items.some(
    (item) => isInside(path, item.path) || holdsPath(item.children ?? [], path)
  );

/**
 * Where in the documentation the reader is, as one label — the edition or
 * the section, and the version: `PHP · 13.x`, `API · v2` — and the tree
 * that goes with it (#197).
 *
 * Below `lg` the sidebar head is gone, and with it the only place the section
 * and the version were said. The context bar under the header shows this
 * label, and the mobile sheet opens on it. A page with no tree of its own —
 * the landing page, a single page with no section — has no scope, and the
 * label is empty.
 */
export function useDuxtScope(
  navigation: Ref<ContentNavigationItem[] | null | undefined>
) {
  const duxt = useDuxtConfig();
  const path = useDuxtPath();
  const { t } = useI18n();
  const sidebar = useDuxtSidebar(navigation);
  const { choices, switchable } = useDuxtVersion();

  // The label `DuxtVersion` shows, so the bar and the switcher agree.
  const version = computed(
    () =>
      sourceForPath(
        path.value,
        choices.value.map((choice) => ({
          ...choice,
          prefix: choicePrefix(choice.to)
        }))
      )?.label ?? duxt.version
  );

  // On a site with editions the edition says where the reader is before the
  // section does: `PHP · 13.x`, not `Guides · 13.x` (review of #212).
  const edition = computed(() => {
    const slug = sourceForPath(path.value, duxt.resolvedSources ?? [])?.edition;
    const item = slug
      ? duxt.editions?.items?.find((entry) => entry.source === slug)
      : undefined;
    return item ? asText(item.label) : undefined;
  });

  // Provided at all, not its value: `false` is a sidebar without a head.
  const inSidebarLayout = inject(duxtSidebarHeadKey, undefined) !== undefined;

  const tree = computed(
    () =>
      path.value !== '/' &&
      (sidebar.groups.value.length > 0 ||
        (sidebar.items.value.length > 0 &&
          (inSidebarLayout || holdsPath(navigation.value ?? [], path.value))))
  );

  const label = computed(() =>
    tree.value
      ? [
          edition.value ??
            asText(sidebar.current.value?.label) ??
            t('duxt.nav.docs'),
          asText(version.value)
        ]
          .filter(Boolean)
          .join(' · ')
      : ''
  );

  return {
    ...sidebar,
    mode: computed(() => duxt.sidebar?.sections ?? 'groups'),
    label,
    switchable
  };
}
