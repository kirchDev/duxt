<script setup lang="ts">
import entries from '#build/duxt-gallery-entries.mjs';

const { locale } = useI18n();
const newest = computed(() => {
  const collator = new Intl.Collator(locale.value);
  return entries
    .toSorted(
      (left, right) =>
        right.added.localeCompare(left.added) ||
        collator.compare(right.name, left.name)
    )
    .slice(0, 4);
});
</script>

<template>
  <ul class="flex flex-wrap justify-center gap-4">
    <li
      v-for="site in newest"
      :key="site.id"
      class="w-full min-w-0 sm:w-[calc(50%-0.5rem)] lg:w-[calc(25%-0.75rem)]"
    >
      <GalleryEntryCard :entry="site" heading="h3" class="h-full" />
    </li>
  </ul>
</template>
