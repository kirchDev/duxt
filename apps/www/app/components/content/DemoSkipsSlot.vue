<script setup lang="ts">
/**
 * A wrapper that never renders its default slot — the case a tab group cannot
 * see coming from the slot alone (review of #202, round 5). Rendered by
 * `demo/docs/7.synced-tabs.md` and checked by `check:interactive`.
 */
defineSlots<{ default?: () => unknown }>();
</script>

<template>
  <p class="text-sm text-muted-foreground">This wrapper renders no tab.</p>
</template>
