<script setup lang="ts">
/**
 * A text the gallery entry wrote, read in its own direction.
 *
 * It may be in another language than the interface around it: an English
 * sentence in an Arabic layout otherwise ends with its full stop on the left.
 * The direction most of its letters have decides, so an Arabic sentence that
 * starts with a product name stays right-to-left.
 */
const props = defineProps<{ text?: string }>();

const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/g;

const dir = computed(() => {
  const letters = props.text?.match(/\p{L}/gu)?.length ?? 0;
  if (!letters) return undefined;

  return (props.text?.match(RTL)?.length ?? 0) * 2 >= letters ? 'rtl' : 'ltr';
});
</script>

<template>
  <bdi :dir="dir">{{ text }}</bdi>
</template>
