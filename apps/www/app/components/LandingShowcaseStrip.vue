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
    .slice(0, 3);
});
</script>

<template>
  <ul class="grid gap-4 sm:grid-cols-3">
    <li v-for="site in newest" :key="site.id" class="min-w-0">
      <GalleryEntryCard :entry="site" heading="h3" class="h-full" />
    </li>
  </ul>
</template>
