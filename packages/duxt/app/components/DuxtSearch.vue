<script setup lang="ts">
const landingOnly = useDuxtConfig().deployment === 'landing';
</script>

<template>
  <DuxtRemoteSearch v-if="landingOnly" />
  <DuxtSearchDialog v-else />
</template>
