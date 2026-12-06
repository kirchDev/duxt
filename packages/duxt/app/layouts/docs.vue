<script setup lang="ts">
const { data: navigation } = await useDuxtNavigation();

const { visible, controls, poweredBy } = useDuxtSidebar(navigation);

// The header reads this to leave search and the version to the sidebar head.
provide(duxtSidebarHeadKey, controls);
// The footer reads this to leave the layer's version to the sidebar's foot
// (#239), wherever the column is drawn.
provide(
  duxtSidebarFootKey,
  computed(() => visible.value && poweredBy.value)
);

// The header the sticky columns hang under, handed down as a variable so the
// columns here and the contents column `pages/[...slug].vue` draws read one
// value. One row since the sections moved into the sidebar.
const headerOffset = '3.75rem';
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

    <DuxtAnnouncements placement="below-header" />

    <!-- Three columns inside one centred container, by default: on a wide
         screen the docs stay a readable block instead of drifting apart. A site
         that sets `--duxt-container-width: none` pins the sidebar and the
         contents to the window edges instead (`duxt.css`). -->
    <div
      class="mx-auto flex w-full max-w-(--duxt-container-width) flex-1 gap-8 px-4 lg:px-8"
    >
      <!-- A div, not an aside. The <nav> inside is the landmark and carries
           the label; a second, unnamed `complementary` around it only makes a
           screen reader's landmark list longer. -->
      <!-- A section with one page has nothing to navigate: the sidebar would be
           a column listing the page the reader is already on. It drops out, and
           the content takes the width. -->
      <div
        v-if="visible"
        data-duxt-sidebar-column
        class="hidden w-56 shrink-0 lg:block"
      >
        <!-- A flex column rather than one scrolling box: the head stays put
             and only the tree under it scrolls. -->
        <div
          class="sticky top-[var(--duxt-header-offset)] flex h-[calc(100vh-var(--duxt-header-offset))] flex-col py-8"
        >
          <DuxtSidebar :label="$t('duxt.nav.docs')" />
        </div>
      </div>

      <!-- The footer belongs to the content column, beside the sidebar rather
           than under it (#219). Under it, the footer ended the row the sticky
           sidebar hangs in, so it pushed the sidebar up the moment it scrolled
           into view — on a short page, after a few hundred pixels. The row now
           runs to the bottom of the page and the sidebar stays put. The row
           already pads the column, so the footer's own inline padding goes. -->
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
