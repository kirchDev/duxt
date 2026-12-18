<script setup lang="ts">
const props = defineProps<{ version: string }>();
const shows = useDuxtSince();
const { t } = useI18n();
const label = computed(() => t('duxt.page.since', { version: props.version }));
</script>

<template>
  <!-- The dot uses the row's end padding or chevron gap, leaving the full
       text width available to the title. -->
  <span
    v-if="shows(props.version)"
    data-duxt-since
    role="img"
    :aria-label="label"
    :title="label"
    class="relative after:absolute after:start-1 after:top-1/2 after:size-1 after:-translate-y-1/2 after:rounded-full after:bg-primary"
  ></span>
</template>
