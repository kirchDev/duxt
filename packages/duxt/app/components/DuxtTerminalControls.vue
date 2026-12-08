<script setup lang="ts">
import type { DuxtPlayback } from '@duxt/composables/useDuxtPlayback';

/** Pause and replay, in the bar of the window a terminal session plays in. */
const props = defineProps<{ playback?: DuxtPlayback }>();

const playing = computed(() => props.playback?.state.value === 'playing');
</script>

<template>
  <div class="flex shrink-0 items-center gap-1">
    <UiButton
      size="icon-sm"
      variant="ghost"
      :aria-label="
        playing ? $t('duxt.terminal.pause') : $t('duxt.terminal.play')
      "
      @click="playback?.toggle()"
    >
      <Icon :name="playing ? 'lucide:pause' : 'lucide:play'" class="size-3.5" />
    </UiButton>
    <UiButton
      size="icon-sm"
      variant="ghost"
      :aria-label="$t('duxt.terminal.replay')"
      @click="playback?.replay()"
    >
      <Icon name="lucide:rotate-ccw" class="size-3.5" />
    </UiButton>
  </div>
</template>
