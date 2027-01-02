<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { cn } from '@duxt/lib/utils';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <div
    data-slot="card-footer"
    :class="
      cn(
        'flex items-center px-(--duxt-card-padding) [.border-t]:pt-(--duxt-card-padding)',
        props.class
      )
    "
  >
    <slot />
  </div>
</template>
