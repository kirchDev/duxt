<script setup lang="ts">
import { generatedWikiCategories } from '../../queries';
import { wikiMessages } from '../utils/wiki-messages';

const appConfig = useAppConfig();
const { t } = useI18n({ useScope: 'local', messages: wikiMessages });
const navigation = useDuxtNavigation();
const { pages, ready, source } = useWikiPages();
await Promise.all([navigation, ready]);

const { items: authored } = useDuxtSection(navigation.data);
const categoryGroup = computed(() => {
  if (source.value?.pageType !== 'article') return;
  const path = `${source.value.prefix}/category`;
  const children = generatedWikiCategories(pages.value ?? [], path);
  if (children.length) return { path, children };
});
const items = computed(() => {
  if (!categoryGroup.value) return authored.value;
  const { path, children } = categoryGroup.value;

  const group = authored.value.find((item) => item.path === path);
  if (!group)
    return [...authored.value, { path, title: t('categories'), children }];

  return authored.value.map((item) =>
    item === group
      ? {
          ...group,
          children: [
            ...(group.children?.length ? group.children : [group]),
            ...children
          ]
        }
      : item
  );
});
const column = computed(
  () => appConfig.wiki?.sidebar !== false && items.value.length > 1
);
provide(duxtSidebarHeadKey, column);

const duxt = useDuxtConfig();
const { sources, switchable } = useDuxtVersion();
const showVersion = computed(
  () => Boolean(source.value?.version) && switchable.value
);
const reserveVersion = computed(() =>
  sources.value.some(
    (entry) =>
      (entry.version || duxt.versions?.length) &&
      versionChoices(sources.value, entry, duxt.versions).length > 1
  )
);

// A collapsed category group omits its links from the HTML Nitro crawls.
if (
  import.meta.prerender &&
  column.value &&
  useRoute().meta.prerenderNavigation !== false &&
  categoryGroup.value
) {
  const localeLink = useDuxtLink();
  prerenderRoutes(
    categoryGroup.value.children.map(({ path }) => localeLink(path)!)
  );
}

// The footer reads this to leave the layer's version to the column's foot
// (#239). Reactive, because the site can switch the column at runtime.
provide(
  duxtSidebarFootKey,
  computed(() => column.value && sidebarShowsVersion(duxt))
);

// The header the sticky columns hang under — `6.5rem` with the section row,
// less without it. Handed down as a variable so the columns here and the
// contents column `pages/[...slug].vue` draws all read one value.
const { headerOffset } = useDuxtSectionRow();
</script>

<template>
  <div
    class="flex min-h-[100dvh] flex-col bg-background text-foreground"
    :style="{ '--duxt-header-offset': headerOffset }"
  >
    <DuxtSkipLink />

    <!-- How far down the page the reader is, and the `?` sheet listing every
         key the theme binds. -->
    <DuxtProgress />
    <DuxtShortcuts />

    <!-- The site the layer is rendering may have something to say. Both strips
         draw nothing at all until `duxt.announcements` holds one, space
         included; the third placement, `above-content`, belongs to the page
         rather than to the shell. -->
    <DuxtAnnouncements placement="above-header" />

    <DuxtHeader />

    <!-- The section row sits with the docs, not in the global header: the
         landing page has no sections to show. -->
    <DuxtSections />

    <DuxtAnnouncements placement="below-header" />

    <div
      data-wiki-layout
      class="mx-auto flex w-full max-w-(--duxt-container-width) flex-1 gap-8 px-4 lg:px-8"
    >
      <!-- A div, not an aside. The <nav> inside is the landmark and carries
           the label; a second, unnamed `complementary` around it only makes a
           screen reader's landmark list longer. -->
      <div
        v-if="column"
        data-wiki-sidebar
        data-duxt-sidebar-column
        class="hidden w-64 shrink-0 lg:-ms-4 lg:block"
      >
        <div
          class="sticky top-[var(--duxt-header-offset)] flex h-[calc(100vh-var(--duxt-header-offset))] flex-col pt-4"
        >
          <nav
            data-duxt-sidebar
            data-wiki-sidebar-nav
            :aria-label="$t('duxt.nav.docs')"
            class="flex h-full min-h-0 flex-col"
          >
            <div
              data-duxt-sidebar-head
              class="flex shrink-0 flex-col gap-2 pe-2 pb-3"
            >
              <DuxtSearch />
              <div
                v-if="showVersion || reserveVersion"
                data-duxt-sidebar-version
                :aria-hidden="!showVersion || undefined"
                :class="{ 'h-8': !showVersion }"
              >
                <DuxtVersion v-if="showVersion" variant="block" />
              </div>
            </div>
            <div
              data-duxt-sidebar-tree
              class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto border-t pe-2 pt-3"
            >
              <DuxtNavigation :items="items" />
            </div>
            <DuxtSidebarFoot />
          </nav>
        </div>
      </div>

      <div
        data-duxt-content-column
        class="flex min-w-0 flex-1 flex-col [&>footer]:px-0"
      >
        <main
          id="duxt-main"
          tabindex="-1"
          class="flex min-w-0 flex-1 outline-none"
        >
          <slot />
        </main>
        <DuxtFooter />
      </div>
    </div>

    <!-- One toaster per layout: toast() needs a mounted target to draw into. -->
    <UiToaster position="bottom-right" />
  </div>
</template>
