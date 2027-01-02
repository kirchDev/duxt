<script setup lang="ts">
import type { DuxtPageTemplateProps } from '@duxt/utils/page-types';
// The keys are spelled out rather than `defineProps<DuxtPageTemplateProps>()`:
// the SFC compiler resolves a whole props type through tsconfig, not Vite's
// alias, so `@duxt/…` fails in a consumer's build (#179). A value type may
// still come from the import. See `tests/sfc-prop-types.test.ts`.
const props = defineProps<{
  page: DuxtPageTemplateProps['page'];
  untranslated: DuxtPageTemplateProps['untranslated'];
  from?: DuxtPageTemplateProps['from'];
  comparison?: boolean;
}>();
const page = computed(() => props.page);
/** The version the page arrived in, as its frontmatter names it. */
const since = computed(() => {
  const value = (page.value as { since?: unknown } | undefined)?.since;
  return typeof value === 'string' ? value : undefined;
});
const path = useDuxtPath();
const duxt = useDuxtConfig();
const heading = useDuxtPageFocus();
const contentLanguage = useDuxtContentLanguage();
const controls = computed(() =>
  duxtPageControls(page.value, {
    breadcrumb: duxt.breadcrumb,
    prevNext: duxt.prevNext,
    feedback: duxt.feedback,
    pageInfo: duxt.pageInfo,
    copyPage: duxt.copyPage,
    fullWidth: duxt.fullWidth,
    toc: duxt.toc?.enabled,
    tocMaxDepth: duxt.toc?.depth
  })
);

const outline = computed(() =>
  controls.value.toc
    ? authoredToc(page.value?.body, controls.value.tocMaxDepth)
    : []
);

const asideLinks = computed(() => (duxt.aside?.links?.length ?? 0) > 0);
// Open for a page without headings too, so the article stays in place between
// pages. Only turning the outline off gives the space back.
const column = computed(() => controls.value.toc || asideLinks.value);
/** Nothing but the page details to put in the column. */
const detailsOnly = computed(
  () => outline.value.length === 0 && !asideLinks.value
);
const measure = computed(() =>
  controls.value.fullWidth
    ? undefined
    : 'max-w-[var(--duxt-reading-width,var(--container-3xl))]'
);
</script>

<template>
  <div
    v-if="page"
    data-duxt-page-columns
    :data-duxt-comparison-page="comparison ? '' : undefined"
    :data-duxt-page-aside="column ? '' : undefined"
    class="flex min-w-0 flex-1 justify-center gap-10"
    :class="column && 'xl:grid xl:grid-cols-[minmax(0,1fr)_14rem]'"
  >
    <!-- A GRID from `xl`, where the contents column shows: its track holds
         the column's place before the column is parsed. The browser paints a
         long page — a comparison is most of a megabyte — before it has read
         to the end, and in a flex row the article first took the column's
         width too and then jumped back once the column arrived. -->
    <!-- `fullWidth` removes the reading measure and NOTHING else: the header,
         the left navigation and the column beside the article all stay, and a
         page that wants those gone says so with their own controls. It is the
         one page control that is off until asked for, because it removes a
         constraint rather than something the shell draws. -->
    <!-- A comparison takes the whole width between the two columns, for its
         tables; everything else in it keeps the reading measure, centred
         (`duxt.css`). -->
    <!-- `xl:w-full`: stretched into its grid track, a comparison article
         still took its tables' minimum width and ran under the column.
         `xl:mx-auto`: the article's track takes all the width beside the
         contents column, which so stands at the end of the block, and an
         article with a reading measure centres in it as in the flex row. -->
    <article
      class="min-w-0 flex-1 py-8 xl:mx-auto xl:w-full"
      :class="
        comparison ? !controls.fullWidth && 'duxt-comparison-article' : measure
      "
    >
      <!-- Below `xl`, where this page's right column is not, the header
           opens the outline as a sidebar. -->
      <DuxtPageOutline :links="outline" />

      <DuxtAnnouncements placement="above-content" />

      <DuxtVersionBanner />

      <!-- A switch to an edition without this page lands here (#194). -->
      <DuxtEditionNotice />

      <DuxtTranslationBanner v-if="untranslated" :from="from" />

      <header class="mb-8 border-b pb-8">
        <DuxtBreadcrumb v-if="controls.breadcrumb" :path="path" class="mb-3" />
        <!-- The copy action sits with the title, not under the article: it is
             what a reader does with the page BEFORE reading it, and a control
             for that at the bottom is a control nobody finds. -->
        <div
          v-bind="contentLanguage"
          class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 sm:flex-nowrap"
        >
          <!-- The `since` badge sits in the heading, as `:since` puts it in
               one: it is part of what the title says. Written against the
               title, so no space is left behind where it does not show. -->
          <h1
            ref="heading"
            tabindex="-1"
            class="min-w-0 text-4xl font-semibold tracking-tight text-balance wrap-break-word outline-none"
          >
            {{ page?.title
            }}<Since
              v-if="since"
              :version="since"
              class="-translate-y-0.75 gap-0.5 px-1 py-px text-xs/4 [&>svg]:size-2.5"
            />
          </h1>

          <DuxtCopyPage
            v-if="controls.copyPage"
            class="mt-1 ms-auto"
            :path="path"
            :title="page?.title"
            :rawbody="(page as { rawbody?: string })?.rawbody"
          />
        </div>
        <p
          v-if="page?.description"
          v-bind="contentLanguage"
          class="mt-3 text-lg text-muted-foreground text-pretty"
        >
          {{ page.description }}
        </p>
      </header>

      <div class="typeset typeset-docs" v-bind="contentLanguage">
        <ContentRenderer
          :value="page"
          :class="
            comparison && !controls.fullWidth
              ? 'duxt-comparison-content'
              : undefined
          "
        />
      </div>

      <DuxtPageNav v-if="controls.prevNext" :path="path" />

      <DuxtPageFeedback v-if="controls.feedback" />

      <!-- Below `xl` the column is not there to hold the details. -->
      <DuxtPageInfo
        v-if="detailsOnly && controls.pageInfo"
        :page="page"
        row
        :class="column && 'xl:hidden'"
      />
    </article>

    <!-- A div for the same reason as the sidebar's: DuxtToc's two <nav>s are
         the landmarks, and both are labelled. -->
    <div v-if="column" class="hidden w-56 shrink-0 xl:block">
      <div
        class="sticky top-[var(--duxt-header-offset)] max-h-[calc(100vh-var(--duxt-header-offset)-1.5rem)] overflow-y-auto py-8"
      >
        <DuxtToc :links="outline" />

        <DuxtPageInfo
          v-if="controls.pageInfo"
          :page="page"
          :class="detailsOnly && 'mt-0! border-t-0! pt-0!'"
        />
      </div>
    </div>
  </div>
</template>
