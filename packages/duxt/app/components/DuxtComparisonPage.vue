<script setup lang="ts">
import type { DuxtPageTemplateProps } from '@duxt/utils/page-types';

defineProps<{
  page: DuxtPageTemplateProps['page'];
  untranslated: DuxtPageTemplateProps['untranslated'];
  from?: DuxtPageTemplateProps['from'];
}>();
</script>

<template>
  <DuxtDocsPage
    :page="page"
    :untranslated="untranslated"
    :from="from"
    comparison
  />
</template>
