<script setup lang="ts">
import { TabsContent } from 'reka-ui';
import type { DuxtTabGroupContext } from './TabGroup.vue';

/**
 * One panel of a `::tab-group` block. A direct child of the block is handed its
 * value by the group (`duxtTabValueKey`); one nested deeper registers its own
 * label with the parent on setup instead, which is what lets the list of
 * triggers be built from children the group cannot see.
 */
const props = defineProps<{ label?: string }>();

const parent = inject<DuxtTabGroupContext | undefined>('duxt-tabs', undefined);
// A direct child is handed its value by the group, which built the trigger
// from the same position; only a tab nested deeper registers to get one.
const value =
  inject(duxtTabValueKey, undefined) ??
  parent?.register(props.label ?? '') ??
  'tab-0';
</script>

<template>
  <TabsContent
    :value="value"
    :data-duxt-tab-panel="label ?? ''"
    :data-duxt-selected="parent?.active?.value === value ? '' : undefined"
    class="pt-2 focus-visible:outline-none [&>*:last-child]:mb-0"
  >
    <slot />
  </TabsContent>
</template>
