<script setup lang="ts">
import type { publishedShowcase } from '../../showcase/entries';
import { showcasePreview } from '../utils/showcase-preview';

const { locale } = useI18n();
const sites = useAppConfig().wwwShowcase as ReturnType<
  typeof publishedShowcase
>;
const newest = computed(() => {
  const collator = new Intl.Collator(locale.value);
  return sites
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
    <li v-for="site in newest" :key="site.website" class="min-w-0">
      <NuxtLink
        :to="site.website"
        external
        class="group block overflow-hidden rounded-xl border bg-card hover:border-foreground/30"
      >
        <img
          :src="showcasePreview(site.preview)"
          alt=""
          loading="lazy"
          decoding="async"
          class="aspect-video w-full border-b object-cover object-top"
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
