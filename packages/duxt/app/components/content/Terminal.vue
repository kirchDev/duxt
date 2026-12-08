<script setup lang="ts">
/** A terminal session in a page: written `steps`, or an asciinema `cast`. */
const props = defineProps<{
  /** Required with `cast`: the recording's name for a screen reader. */
  title?: string;
  steps?: object[];
  cast?: string;
  speed?: number | string;
  maxPause?: number | string;
  loop?: boolean;
  /** Any CSS length. Defaults to the session's own height; `24rem` for a recording. */
  height?: string;
}>();

const { t } = useI18n();

const tab = computed(() => {
  const shared = {
    label: props.title || t('duxt.terminal.title'),
    loop: props.loop
  };

  return props.cast
    ? {
        ...shared,
        cast: props.cast,
        speed: Number(props.speed) || undefined,
        maxPause: Number(props.maxPause) || undefined
      }
    : {
        ...shared,
        terminal: (props.steps ?? []) as DuxtResolved<DuxtTerminalStep>[]
      };
});
</script>

<template>
  <DuxtLiveWindow
    :tabs="[tab]"
    :height="height ?? duxtTerminalHeight(tab)"
    class="not-typeset my-6"
  />
</template>
