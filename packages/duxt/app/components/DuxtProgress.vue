<script setup lang="ts">
/**
 * How far down the page the reader is.
 *
 * A two-pixel rule rather than a number: on a long reference page the useful
 * question is "am I near the end", and a percentage answers it worse than a
 * line does. `aria-hidden`, because it says nothing a screen reader cannot
 * already ask the document.
 *
 * Measured against the document, not against a scroll container, so it is
 * correct on the docs layout and on the landing page alike.
 *
 * `inline` is the context bar's: the rule along that bar's lower edge, where
 * the reader is already looking. While a context bar is on screen the page's
 * own rule under the header steps aside, so there is only ever one. `progress:
 * false` in the app config turns both off.
 */
withDefaults(defineProps<{ inline?: boolean }>(), { inline: false });

const duxt = useDuxtConfig();
const progress = ref(0);

useDuxtViewportMeasure(() => {
  const doc = document.documentElement;
  const scrollable = doc.scrollHeight - doc.clientHeight;

  progress.value = scrollable > 0 ? (doc.scrollTop / scrollable) * 100 : 0;
});
</script>

<template>
  <div
    v-if="duxt.progress !== false"
    aria-hidden="true"
    data-duxt-progress
    :class="
      inline
        ? 'pointer-events-none absolute inset-x-0 -bottom-px h-0.5'
        : 'pointer-events-none fixed inset-x-0 top-[calc(3.5rem+1px+var(--duxt-announcement-height))] z-50 h-0.5 max-xl:[:root:has([data-duxt-context-bar])_&]:hidden'
    "
  >
    <div
      class="h-full bg-primary transition-[width] duration-75"
      :style="{ width: `${progress}%` }"
    />
  </div>
</template>
