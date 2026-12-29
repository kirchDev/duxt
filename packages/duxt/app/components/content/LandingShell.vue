<script setup lang="ts">
defineProps<{ wide?: boolean; padBottom?: boolean }>();

provide(DUXT_LANDING_IN_CONTENT, true);
</script>

<template>
  <DuxtLandingShell :wide="wide" :pad-bottom="padBottom">
    <slot />
  </DuxtLandingShell>
</template>
