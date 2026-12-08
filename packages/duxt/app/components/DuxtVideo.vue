<script setup lang="ts">
import type { DuxtVideoProvider } from '@duxt/utils/video-embed';

/** The frame `::youtube` and `::vimeo` share. */
const props = defineProps<{
  provider: DuxtVideoProvider;
  id: string | number;
  title: string;
  start?: string | number;
  hash?: string;
  poster?: string;
}>();

const src = computed(() => duxtVideoEmbedUrl(props.provider, props));

const consent = useDuxtConsent();
const frame = useTemplateRef<HTMLIFrameElement>('frame');

// The server renders the placeholder for everybody, so a stored choice counts
// only once this component has hydrated.
const hydrated = ref(!useNuxtApp().isHydrating);
onMounted(() => (hydrated.value = true));

/** The reader loaded this one video. */
const once = ref(false);
const held = computed(
  () =>
    consent.connected.value &&
    !once.value &&
    !(hydrated.value && consent.allowed(props.provider))
);

watch(
  () => consent.allowed(props.provider),
  (allowed) => {
    if (allowed === false) once.value = false;
  }
);

async function load() {
  once.value = true;
  await nextTick();
  // The button that had the focus is gone.
  frame.value?.focus();
}

function allow() {
  consent.allow(props.provider);
  void load();
}
</script>

<template>
  <DuxtVideoPlaceholder
    v-if="held"
    :provider="provider"
    :title="title"
    :poster="poster"
    @load="load"
    @allow="allow"
  />
  <!-- YouTube refuses to play without a referrer, so the origin is sent
       whatever policy the site sets. -->
  <iframe
    v-else
    ref="frame"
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
