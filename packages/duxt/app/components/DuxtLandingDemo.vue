<script setup lang="ts">
const props = defineProps<{
  tabs: readonly DuxtResolved<DuxtDemoTab>[];
  height?: string;
  poster?: DuxtResolved<DuxtPreview>;
  title?: string;
  headingId?: string;
  prefetch?: boolean;
}>();
const generatedId = useId();
const id = computed(() => props.headingId ?? generatedId);
const terminalOnly = computed(() => props.tabs.every((tab) => !('to' in tab)));
</script>

<template>
  <section
    class="mx-auto w-full max-w-(--duxt-container-width) px-4 lg:px-8"
    :aria-labelledby="id"
  >
    <h2 :id="id" class="sr-only">
      {{ title ?? $t('duxt.defaults.landing.demoTitle') }}
    </h2>

    <DuxtLiveWindow
      :class="{ 'mx-auto max-w-4xl': terminalOnly }"
      :tabs="tabs"
      :height="height"
      :poster="poster?.src"
      :poster-dark="poster?.srcDark"
      :poster-alt="poster?.alt"
      :live="poster?.live ?? true"
      :prefetch="prefetch"
    />
  </section>
</template>
