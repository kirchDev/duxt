<script setup lang="ts">
import type { DuxtTocLink } from '@duxt/utils/page-controls';
// Publishes the page's headings to the header's contents sidebar
// (`useDuxtOutline`), and marks the page as having some. The mark is what
// shows the header's button: CSS reads it, so the server draws the button
// exactly where a page has an outline, while the header itself renders before
// the page and could not know.
const props = defineProps<{ links: DuxtTocLink[] }>();

const { links } = useDuxtOutline();
watch(
  () => props.links,
  (value) => {
    links.value = value;
  },
  { immediate: true }
);
onUnmounted(() => {
  if (links.value === props.links) links.value = [];
});
</script>

<template>
  <span v-if="links.length" data-duxt-outline hidden />
</template>
