<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { cn } from '@duxt/lib/utils';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <div
    data-slot="card-content"
    :class="cn('px-(--duxt-card-padding)', props.class)"
  >
    <slot />
  </div>
</template>
