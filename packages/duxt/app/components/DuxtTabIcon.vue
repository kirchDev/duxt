<script setup lang="ts">
/**
 * The mark on a tab. One that loses its white parts on a light background is
 * drawn twice and swapped by the theme class (`duxtLightIcons`).
 */
const props = defineProps<{ name: string }>();

const light = computed(() => duxtLightIcons[props.name]);
</script>

<template>
  <Icon v-if="light" :name="light" class="size-3.5 shrink-0 dark:hidden" />
  <Icon
    :name="name"
    class="size-3.5 shrink-0"
    :class="light ? 'hidden dark:block' : ''"
  />
</template>
