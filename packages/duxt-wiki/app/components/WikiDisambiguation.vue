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
}>();
</script>
<template><WikiArticle v-bind="props" data-wiki-disambiguation /></template>
