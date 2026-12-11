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

const column = computed(
  () => outline.value.length > 0 || (duxt.aside?.links?.length ?? 0) > 0
);
const measure = computed(() =>
  controls.value.fullWidth ? undefined : 'max-w-3xl'
);
</script>

<template>
  <div
    v-if="page"
    data-duxt-page-columns
    :data-duxt-comparison-page="comparison ? '' : undefined"
    class="flex min-w-0 flex-1 justify-center gap-10"
  >
    <!-- `fullWidth` removes the reading measure and NOTHING else: the header,
         the left navigation and the column beside the article all stay, and a
         page that wants those gone says so with their own controls. It is the
         one page control that is off until asked for, because it removes a
         constraint rather than something the shell draws. -->
    <article
      class="min-w-0 flex-1 py-8"
      :class="comparison ? undefined : measure"
    >
      <!-- Below `lg`: the scope and the contents, where the sidebar head
           and this page's right column are not (#197). Up to `xl`: the
           contents alone. -->
      <DuxtContextBar :links="comparison ? [] : outline" />

      <DuxtAnnouncements placement="above-content" />

      <DuxtVersionBanner />

      <!-- A switch to an edition without this page lands here (#194). -->
      <DuxtEditionNotice />

      <DuxtTranslationBanner v-if="untranslated" :from="from" />

      <header class="mb-8 border-b pb-8" :class="comparison && measure">
        <DuxtBreadcrumb v-if="controls.breadcrumb" :path="path" class="mb-3" />
        <!-- The copy action sits with the title, not under the article: it is
             what a reader does with the page BEFORE reading it, and a control
             for that at the bottom is a control nobody finds. -->
        <div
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
            {{ page?.title }}<Since v-if="since" :version="since" />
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
          class="mt-3 text-lg text-muted-foreground text-pretty"
        >
          {{ page.description }}
        </p>
      </header>

      <DuxtToc
        v-if="comparison && outline.length"
        :links="outline"
        inline
        class="mb-8"
        :class="measure"
      />

      <div class="typeset typeset-docs">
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

      <DuxtToc
        v-if="comparison && duxt.aside?.links?.length"
        :links="[]"
        class="mt-8"
      />

      <DuxtPageInfo
        v-if="(comparison || !column) && controls.pageInfo"
        :page="page"
        row
      />
    </article>

    <!-- A div for the same reason as the sidebar's: DuxtToc's two <nav>s are
         the landmarks, and both are labelled. -->
    <div v-if="!comparison && column" class="hidden w-56 shrink-0 xl:block">
      <div
        class="sticky top-[var(--duxt-header-offset)] max-h-[calc(100vh-var(--duxt-header-offset)-1.5rem)] overflow-y-auto py-8"
      >
        <DuxtToc :links="outline" />

        <DuxtPageInfo v-if="controls.pageInfo" :page="page" />
      </div>
    </div>
  </div>
</template>
