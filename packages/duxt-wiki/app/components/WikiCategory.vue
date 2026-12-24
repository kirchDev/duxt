<script setup lang="ts">
import type { DuxtPageTemplateProps } from '@duxt/utils/page-types';
import { visibleWikiCategoryNames, wikiCategory } from '../../queries';
import { wikiCategoryName } from '../../article';
// The keys are spelled out rather than `defineProps<DuxtPageTemplateProps>()`:
// the SFC compiler resolves a whole props type through tsconfig, not Vite's
// alias, so `@duxt/…` fails in a consumer's build (#179). A value type may
// still come from the import. See `tests/sfc-prop-types.test.ts`.
const props = defineProps<{
  page: DuxtPageTemplateProps['page'];
  untranslated: DuxtPageTemplateProps['untranslated'];
  from?: DuxtPageTemplateProps['from'];
}>();
const { pages, ready } = useWikiPages();
await ready;
const category = computed(() => {
  const segment = props.page.path.split('/').at(-1)!;
  const wikiPages = pages.value ?? [];
  const name = wikiCategoryName(segment, visibleWikiCategoryNames(wikiPages));
  return wikiCategory(wikiPages, name ?? props.page.title ?? segment);
});
const link = useDuxtLink();
</script>
<template>
  <WikiArticle v-bind="props"
    ><section data-wiki-category class="mt-6 border-t pt-5">
      <h2><WikiText :text="page.title" /></h2>
      <ul class="mt-3 grid gap-2 sm:grid-cols-2">
        <li v-for="member in category.members" :key="member.path">
          <NuxtLink :to="link(member.path)" class="wrap-anywhere"
            ><WikiText :text="member.title"
          /></NuxtLink>
        </li>
      </ul></section
  ></WikiArticle>
</template>
