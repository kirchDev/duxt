<script setup lang="ts">
const appConfig = useAppConfig();
const sidebar = computed(
  () => (appConfig.wiki as { sidebar?: boolean } | undefined)?.sidebar === true
);
const { data: navigation } = await useDuxtNavigation();

const { items } = useDuxtSection(navigation);

// The column is drawn only when the wiki opts in and there is more than one
// page to list.
const column = computed(() => sidebar.value && items.value.length > 1);

// The footer reads this to leave the layer's version to the column's foot
// (#239). Reactive, because the site can switch the column at runtime.
const duxt = useDuxtConfig();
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
      <!-- A section with one page has nothing to navigate: the sidebar would be
           a column listing the page the reader is already on. It drops out, and
           the content takes the width. -->
      <div
        v-if="column"
        data-wiki-sidebar
        data-duxt-sidebar-column
        class="hidden w-56 shrink-0 lg:block"
      >
        <!-- A flex column, as in the docs layout: the tree scrolls and the
             layer's version stays at its foot (#239). The column is the
             landmark, foot included, as `DuxtSidebar`'s is: a link pinned
             outside the labelled navigation is lost to a reader moving by
             landmarks (review of #239, round 2). The tree inside it is then a
             plain list, not a second landmark. -->
        <nav
          data-wiki-sidebar-nav
          :aria-label="$t('duxt.nav.docs')"
          class="sticky top-[var(--duxt-header-offset)] flex h-[calc(100vh-var(--duxt-header-offset))] flex-col pt-8"
        >
          <div class="min-h-0 flex-1 overflow-y-auto pe-2">
            <DuxtNavigation :items="items" />
          </div>
          <DuxtSidebarFoot />
        </nav>
      </div>

      <main
        id="duxt-main"
        tabindex="-1"
        class="flex min-w-0 flex-1 outline-none"
      >
        <slot />
      </main>
    </div>

    <DuxtFooter />

    <!-- One toaster per layout: toast() needs a mounted target to draw into. -->
    <UiToaster position="bottom-right" />
  </div>
</template>
