<script setup lang="ts">
/**
 * `::youtube` — a YouTube video on the page.
 *
 *     ::youtube{id="aqz-KE-bpKQ" title="Big Buck Bunny"}
 *     ::
 */
withDefaults(
  defineProps<{
    id: string | number;
    title?: string;
    start?: string | number;
  }>(),
  { title: 'YouTube', start: undefined }
);
</script>

<template>
  <DuxtVideo :id="id" provider="youtube" :title="title" :start="start" />
</template>
