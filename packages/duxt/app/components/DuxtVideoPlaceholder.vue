<script setup lang="ts">
import type { DuxtVideoProvider } from '@duxt/utils/video-embed';

/** In a video's place until the reader agrees. Requests nothing from the provider. */
const props = defineProps<{
  provider: DuxtVideoProvider;
  title: string;
  poster?: string;
}>();
defineEmits<{ load: []; allow: [] }>();

const name = computed(() =>
  props.provider === 'youtube' ? 'YouTube' : 'Vimeo'
);
const interfaceLanguage = useDuxtInterfaceLanguage();
</script>

<template>
  <div
    role="group"
    :aria-label="title"
    :data-duxt-video-placeholder="provider"
    class="not-typeset relative my-6 flex aspect-video w-full items-center justify-center rounded-lg border bg-muted p-3"
  >
    <template v-if="poster">
      <img
        v-if="proseImagePassThrough(poster)"
        :src="poster"
        alt=""
        loading="lazy"
        class="absolute inset-0 size-full rounded-[inherit] object-cover"
      />
      <NuxtImg
        v-else
        :src="poster"
        :sizes="PROSE_IMAGE_SIZES"
        alt=""
        loading="lazy"
        class="absolute inset-0 size-full rounded-[inherit] object-cover"
      />
    </template>
    <!-- The interface asks for consent, whatever the page is written in. -->
    <div
      v-bind="interfaceLanguage"
      class="relative flex max-w-md flex-col items-center gap-3 rounded-md bg-background p-4 text-center text-sm text-foreground"
    >
      <p class="font-medium"><DuxtBidi :text="title" /></p>
      <p class="text-muted-foreground">
        {{ $t('duxt.page.video.notice', { provider: name }) }}
      </p>
      <div class="flex flex-wrap justify-center gap-2">
        <UiButton variant="outline" size="sm" @click="$emit('load')">
          {{ $t('duxt.page.video.load') }}
        </UiButton>
        <UiButton variant="outline" size="sm" @click="$emit('allow')">
          {{ $t('duxt.page.video.allow', { provider: name }) }}
        </UiButton>
      </div>
    </div>
  </div>
</template>
