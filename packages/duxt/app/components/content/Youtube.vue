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
    /** An image of your own, shown while the video waits for consent. */
    poster?: string;
  }>(),
  { title: 'YouTube', start: undefined, poster: undefined }
);
</script>

<template>
  <DuxtVideo
    :id="id"
    provider="youtube"
    :title="title"
    :start="start"
    :poster="poster"
  />
</template>
