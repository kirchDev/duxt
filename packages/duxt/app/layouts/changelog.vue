<script setup lang="ts">
/**
 * The shell a release history gets: the releases beside it, and a reading
 * column for the entries.
 *
 * THE SECOND NAME THROUGH THE SHARED SLOT (`DuxtSectionType.layout`), and the
 * shape a changelog needs — which is not the shape the API reference needed.
 * `reference` hands its page the whole column it has, because parameter tables
 * and a request client want it; a release note is prose, and prose set across
 * that column is unreadable. So the column is capped at a measure and the
 * releases take the sidebar. Both shells stop at the same container width the
 * header and the footer do — the difference is what each gives its page inside that.
 *
 * Two differences from `docs`, and both follow from what the pages ARE. The
 * sidebar is the release list rather than a prose tree — same navigation, same
 * collection, because a generated section is an ordinary collection and its
 * pages are the releases. And the reading column is capped inside a window that
 * still leaves room for the contents on the right, which is why `main` carries
 * a width rather than the page: a layout owns how wide its prose is set, and
 * `pages/[...slug].vue` draws the same column for every generated section.
 *
 * The contents column IS there, and its links are not the ones Content found:
 * a release page's headings are drawn by `ChangelogGroup` from a prop, so the
 * outline is read back off the page's own AST — see `generated-toc.ts`.
 *
 * Bound only by the SPLIT granularity. A changelog asked for as the one file it
 * was written as is an ordinary docs page and renders in the docs shell — see
 * `changelogSectionType.layout`.
 *
 * A page rendered here draws its own header: see the `owned` computed in
 * `pages/[...slug].vue`.
 */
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
           docs layout: the column would list the page the reader is on. That is
           the whole overview of a changelog with a single release. -->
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
          <DuxtSidebar :label="$t('duxt.changelog.releases')" />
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
          class="mx-auto flex w-full min-w-0 max-w-5xl flex-1 outline-none"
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
