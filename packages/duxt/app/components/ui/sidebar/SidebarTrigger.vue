<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { cn } from '@duxt/lib/utils';
import { Button } from '@duxt/components/ui/button';
import { useSidebar } from './utils';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();

const { toggleSidebar } = useSidebar();
</script>

<template>
  <Button
    data-sidebar="trigger"
    data-slot="sidebar-trigger"
    variant="ghost"
    size="icon"
    :class="cn('h-7 w-7', props.class)"
    @click="toggleSidebar"
  >
    <Icon name="lucide:panel-left" class="rtl:-scale-x-100" />
    <span class="sr-only">{{ $t('duxt.ui.sidebar.toggle') }}</span>
  </Button>
</template>
