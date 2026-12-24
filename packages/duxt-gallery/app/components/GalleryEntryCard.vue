<script setup lang="ts">
import type { GalleryEntry } from '../types/gallery';
import {
  galleryKindLabel,
  galleryLabel,
  galleryMessages,
  galleryPackageLabel,
  websiteKind
} from '../utils/gallery-messages';

const props = withDefaults(
  defineProps<{
    entry: GalleryEntry;
    heading?: 'h2' | 'h3';
  }>(),
  { heading: 'h2' }
);

const i18n = useI18n();
const { locale } = i18n;
const config = useAppConfig().gallery;
const text = computed(() =>
  galleryMessages(i18n, locale.value, config.messages)
);
const facets = {
  kind: true,
  category: true,
  official: false,
  packages: true,
  ...config.facets
};
const kind = computed(() =>
  (config.kinds ?? [websiteKind]).find(({ id }) => id === props.entry.kind)
);
const category = computed(() =>
  config.categories?.find(({ id }) => id === props.entry.category)
);
</script>

<template>
  <component
    :is="entry.website ? 'a' : 'article'"
    v-bind="
      entry.website
        ? { href: entry.website, target: '_blank', rel: 'noopener' }
        : {}
    "
    class="showcase-site group flex min-w-0 flex-col rounded-xl border border-border bg-card text-card-foreground shadow-sm"
    :class="
      entry.website &&
      'hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
    "
  >
    <img
      :src="entry.preview"
      :alt="entry.previewAlt ?? ''"
      width="1280"
      height="720"
      class="aspect-video w-full rounded-t-xl border-b border-border object-cover"
      loading="lazy"
    />
    <div class="flex flex-1 flex-col gap-3 p-4">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <component
          :is="heading"
          class="wrap-anywhere text-base font-semibold group-hover:text-primary"
        >
          <GalleryText :text="entry.name" />
        </component>
        <span
          v-if="facets.official"
          class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium"
          :class="
            entry.official
              ? 'bg-primary/10 text-primary'
              : 'bg-muted text-muted-foreground'
          "
        >
          <Icon
            :name="entry.official ? 'lucide:badge-check' : 'lucide:users-round'"
            class="size-3"
          />
          {{ entry.official ? text.official : text.community }}
        </span>
      </div>
      <p class="line-clamp-2 text-sm text-muted-foreground">
        <GalleryText :text="entry.description" />
      </p>
      <div class="mt-auto flex flex-wrap gap-1.5 text-xs">
        <span
          v-if="facets.kind"
          class="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-0.5"
        >
          <Icon :name="kind?.icon ?? 'lucide:box'" class="size-3" />
          {{ galleryKindLabel(i18n, kind, locale, entry.kind) }}
        </span>
        <span
          v-if="entry.category && facets.category"
          class="rounded-md border border-border px-1.5 py-0.5"
          >{{ galleryLabel(category?.label, locale, entry.category) }}</span
        >
        <span
          v-for="name in facets.packages ? entry.packages : []"
          :key="name"
          class="rounded-md bg-muted px-1.5 py-0.5"
          ><GalleryText
            :text="galleryPackageLabel(name, config.packageLabelPrefix)"
        /></span>
      </div>
      <span
        v-if="entry.website"
        class="break-all text-xs text-muted-foreground"
      >
        <bdi dir="ltr"
          ><DuxtLinkLabel :label="entry.website.slice(8)" external
        /></bdi>
      </span>
    </div>
  </component>
</template>
