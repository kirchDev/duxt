<script setup lang="ts">
import type { DuxtVideoProvider } from '@duxt/utils/video-embed';

/** The frame `::youtube` and `::vimeo` share. */
const props = defineProps<{
  provider: DuxtVideoProvider;
  id: string | number;
  title: string;
  start?: string | number;
  hash?: string;
}>();

const src = computed(() => duxtVideoEmbedUrl(props.provider, props));
</script>

<template>
  <!-- YouTube refuses to play without a referrer, so the origin is sent
       whatever policy the site sets. -->
  <iframe
    :src="src"
    :title="title"
    :data-duxt-video="provider"
    loading="lazy"
    referrerpolicy="strict-origin-when-cross-origin"
    allow="encrypted-media; fullscreen; picture-in-picture; web-share"
    allowfullscreen
    class="my-6 aspect-video w-full rounded-lg border bg-muted"
  />
</template>
