<script lang="ts" setup>
import type { HTMLAttributes } from 'vue';
import { cn } from '@duxt/lib/utils';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <span
    data-slot="breadcrumb-ellipsis"
    role="presentation"
    aria-hidden="true"
    :class="cn('flex size-9 items-center justify-center', props.class)"
  >
    <slot>
      <Icon name="lucide:ellipsis" class="size-4" />
    </slot>
    <span class="sr-only">{{ $t('duxt.ui.more') }}</span>
  </span>
</template>
