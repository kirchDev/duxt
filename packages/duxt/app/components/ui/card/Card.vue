<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { cn } from '@duxt/lib/utils';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <div
    data-slot="card"
    :class="
      cn(
        'bg-card text-card-foreground flex flex-col gap-(--duxt-card-padding) rounded-xl border py-(--duxt-card-padding) shadow-sm',
        props.class
      )
    "
  >
    <slot />
  </div>
</template>
