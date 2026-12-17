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
      <NuxtLink :to="site.website" external class="group block h-full">
        <UiCard
          class="h-full gap-0 py-0 transition-colors group-hover:border-foreground/20 group-hover:bg-muted/30"
        >
          <img
            :src="site.preview"
            alt=""
            loading="lazy"
            decoding="async"
            class="aspect-video w-full rounded-t-xl border-b object-cover object-top"
          />
          <span
            class="flex items-center justify-between gap-2 px-6 py-4 text-base font-semibold tracking-tight wrap-anywhere"
          >
            {{ site.name }}
            <Icon
              name="lucide:arrow-up-right"
              class="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
            />
          </span>
        </UiCard>
      </NuxtLink>
    </li>
  </ul>
</template>
