<script setup lang="ts">
/**
 * A component that draws a tab from its own template rather than its slot —
 * the inverse of `DemoSkipsSlot`: the group learns of it only when it renders.
 * Rendered by `demo/docs/7.synced-tabs.md` and checked by `check:interactive`.
 */
</script>

<template>
  <Tab label="Drawn by a component">
    <p>The panel a component drew.</p>
  </Tab>
</template>
