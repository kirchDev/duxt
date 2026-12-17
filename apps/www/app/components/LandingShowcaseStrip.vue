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
      <NuxtLink
        :to="site.website"
        external
        class="group block h-full rounded-xl border bg-card transition-colors hover:border-foreground/20 hover:bg-muted/30"
      >
        <img
          :src="site.preview"
          alt=""
          loading="lazy"
          decoding="async"
          class="aspect-video w-full rounded-t-xl border-b object-cover object-top"
        />
        <span
          class="flex items-center justify-between gap-2 px-4 py-3 text-sm font-medium"
        >
          {{ site.name }}
          <Icon
            name="lucide:arrow-up-right"
            class="size-4 shrink-0 text-muted-foreground"
          />
        </span>
      </NuxtLink>
    </li>
  </ul>
</template>
