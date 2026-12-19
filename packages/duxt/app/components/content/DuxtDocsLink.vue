<script setup lang="ts">
defineProps<{ to?: string }>();
const docsLink = useDuxtDocsLink();
</script>

<template>
  <NuxtLink :to="docsLink(to)"><slot /></NuxtLink>
</template>
