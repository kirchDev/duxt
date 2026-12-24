<script setup lang="ts">
const props = defineProps<{ text?: string; since?: unknown }>();
const shows = useDuxtSince();
const version = computed(() =>
  typeof props.since === 'string' && shows(props.since)
    ? props.since
    : undefined
);

// Give the badge and the last word one inline box, leaving the rest of the
// title free to wrap. A long unbroken word can still wrap inside the box.
const words = computed(() => {
  const title = props.text?.trimEnd() ?? '';
  const last = title.match(/\S+$/)?.[0] ?? '';
  return { start: title.slice(0, title.length - last.length), last };
});
</script>

<template>
  <span data-duxt-navigation-title class="min-w-0 wrap-anywhere">
    <template v-if="version">
      {{ words.start
      }}<span class="inline-flex max-w-full items-end gap-1.5">
        <span class="min-w-0">{{ words.last }}</span>
        <DuxtSinceMarker :version="version" />
      </span>
    </template>
    <template v-else><DuxtBidi :text="text" /></template>
  </span>
</template>
