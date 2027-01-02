<script setup lang="ts">
import type { DuxtPageTemplateProps } from '@duxt/utils/page-types';
import { wikiPageKey } from '../../wiki-maintenance';
// The keys are spelled out rather than `defineProps<DuxtPageTemplateProps>()`:
// the SFC compiler resolves a whole props type through tsconfig, not Vite's
// alias, so `@duxt/…` fails in a consumer's build (#179). A value type may
// still come from the import. See `tests/sfc-prop-types.test.ts`.
const props = defineProps<{
  page: DuxtPageTemplateProps['page'];
  untranslated: DuxtPageTemplateProps['untranslated'];
  from?: DuxtPageTemplateProps['from'];
}>();
const page = computed(() => props.page);
const wiki = useWikiLinks(page, () => props.from);
await wiki.ready;
const path = useDuxtPath();
const duxt = useDuxtConfig();
const heading = useDuxtPageFocus();
const { content: contentLanguage } = useWikiDirection();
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
const backlinks = computed(() => {
  const delivered =
    wiki.allPages.value.find(
      (row) =>
        row.path === props.page.path &&
        row.collection === wiki.context.value?.source.collection
    ) ?? wiki.allPages.value.find((row) => row.path === props.page.path);
  return delivered
    ? (wiki.maintenance.value.backlinks[wikiPageKey(delivered)] ?? [])
    : [];
});
</script>

<template>
  <div
    v-if="page"
    data-duxt-page-columns
    :data-duxt-page-aside="column ? '' : undefined"
    class="flex min-w-0 flex-1 justify-center gap-10"
    :class="column && 'xl:grid xl:grid-cols-[minmax(0,1fr)_14rem]'"
  >
    <article
      data-wiki-article
      class="min-w-0 flex-1 py-8 xl:mx-auto xl:w-full"
      :class="
        !controls.fullWidth &&
        'max-w-[var(--duxt-reading-width,var(--container-3xl))]'
      "
    >
      <DuxtPageOutline :links="outline" />

      <DuxtAnnouncements placement="above-content" />

      <DuxtVersionBanner />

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
          <h1
            ref="heading"
            tabindex="-1"
            class="min-w-0 text-4xl font-semibold tracking-tight text-balance wrap-break-word outline-none"
          >
            {{ page?.title }}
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
        <ContentRenderer :value="{ ...page, body: wiki.body.value }" />
        <slot />
      </div>

      <WikiBacklinks :pages="backlinks" />

      <div
        v-if="controls.pageInfo"
        data-wiki-page-info
        :class="column && 'xl:hidden'"
      >
        <DuxtPageInfo :page="page" row />
      </div>

      <!-- The cards are their own separation; a rule above them would be the
           third in a row after the backlinks and the page info. -->
      <DuxtPageNav
        v-if="controls.prevNext"
        :path="path"
        class="mt-8! border-t-0! pt-0!"
      />

      <DuxtPageFeedback v-if="controls.feedback" />
    </article>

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
