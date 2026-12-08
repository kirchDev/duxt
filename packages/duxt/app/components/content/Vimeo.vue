<script setup lang="ts">
/**
 * `::vimeo` — a Vimeo video on the page.
 *
 *     ::vimeo{id="1084537" title="Big Buck Bunny"}
 *     ::
 */
withDefaults(
  defineProps<{
    id: string | number;
    title?: string;
    start?: string | number;
    /** For an unlisted video: the part after the id in its link. */
    hash?: string;
  }>(),
  { title: 'Vimeo', start: undefined, hash: undefined }
);
</script>

<template>
  <DuxtVideo
    :id="id"
    provider="vimeo"
    :title="title"
    :start="start"
    :hash="hash"
  />
</template>
