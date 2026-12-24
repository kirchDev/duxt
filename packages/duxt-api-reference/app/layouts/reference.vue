<script setup lang="ts">
/**
 * The layout a generated section's type binds when the docs shell will not do.
 *
 * THE FIRST NAME THROUGH THE SHARED SLOT (`DuxtSectionType.layout`), and the
 * shape the API reference needs: the operations on the left, and the whole
 * remaining width for the page — which then splits itself into the description
 * and the client, because those two are properties of the operation and a
 * layout cannot reach them.
 *
 * ONE difference from `docs`, and it is the sidebar: the endpoint list rather
 * than a prose tree — the same navigation, from the same collection, because a
 * generated section is an ordinary collection and its pages ARE the endpoints.
 *
 * The WIDTH is not a difference, and it was: this shell ran to 100rem where
 * every other one on the site stops at 90rem, so on a wide screen the reference
 * stood ten rem past the header above it and the footer below it. The argument
 * for it — parameter tables and a request client want room — was an argument
 * about the OPERATION, which splits itself and can be given that room there;
 * it was never an argument for the page hanging over the site's own edge.
 * Alignment with the header is worth more than ten rem nobody asked for.
 *
 * A page rendered here draws its own header: see the `owned` computed in
 * `pages/[...slug].vue`.
 *
 * NO CONTENTS COLUMN, and it is this layout that has to say so — the page
 * cannot know. An operation already fills its right-hand side with the request
 * client, and a second sticky column beside that one is two columns of
 * furniture around a table of parameters. `provide` before any await, or the
 * value never reaches the page.
 */
provide(DUXT_ASIDE, false);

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
const headerOffset = 'calc(3.75rem + var(--duxt-announcement-height, 0px))';
</script>

<template>
  <div
    class="flex min-h-[100dvh] flex-col bg-background text-foreground"
    :style="{ '--duxt-header-offset': headerOffset }"
  >
    <DuxtSkipLink />

    <DuxtProgress />
    <DuxtShortcuts />

    <!-- The site the layer is rendering may have something to say. Both strips
         draw nothing at all until `duxt.announcements` holds one, space
         included; the third placement, `above-content`, belongs to the page
         rather than to the shell. -->
    <DuxtAnnouncements placement="above-header" />

    <DuxtHeader />

    <DuxtAnnouncements placement="below-header" />

    <div
      class="mx-auto flex w-full max-w-(--duxt-container-width) flex-1 gap-8 px-4 lg:px-8"
    >
      <!-- A section with one page has nothing to navigate, exactly as in the
           docs layout: the column would list the page the reader is on. -->
      <div
        v-if="visible"
        data-duxt-sidebar-column
        class="hidden w-64 shrink-0 lg:-ms-4 lg:block"
      >
        <!-- A flex column rather than one scrolling box: the head stays put
             and only the tree under it scrolls. -->
        <div
          class="sticky top-[var(--duxt-header-offset)] flex h-[calc(100vh-var(--duxt-header-offset))] flex-col pt-4"
        >
          <DuxtSidebar :label="$t('duxt.openapi.endpoints')" />
        </div>
      </div>

      <!-- The footer belongs to the content column, as in the docs layout: under
           the row, it pushed the sticky sidebar up at the end of the page. -->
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
