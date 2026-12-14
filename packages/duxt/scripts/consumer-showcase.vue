<script setup lang="ts">
withDefaults(defineProps<{ label?: string }>(), { label: 'Default demo' });
const count = ref(0);
</script>

<template>
  <div data-fixture-showcase-demo>
    <button type="button" @click="count++">{{ label }}: {{ count }}</button>
    <p v-if="count" class="min-h-32">Expanded demo content</p>
  </div>
</template>
