<script setup lang="ts">
import { TabsContent } from 'reka-ui';
import type { DuxtTabGroupContext } from './TabGroup.vue';

/**
 * One panel of a `::tab-group` block — when the group handed it a value
 * (`duxtTabValueKey`): it is the group's own block, or under a native element
 * such as `:::div`, and its trigger was built from the same position. A tab
 * the group did not hand a value — one inside another component, or outside
 * any group — is plain content (maintainer verdict on #192, option A).
 */
defineProps<{
  label?: string;
  /** The trigger's icon, read by the group; the label decides without one. */
  icon?: string;
}>();

const parent = inject<DuxtTabGroupContext | undefined>('duxt-tabs', undefined);
const value = inject(duxtTabValueKey, undefined);
// What this panel holds is not the group's to hand a value to.
provide(duxtTabValueKey, undefined);
</script>

<template>
  <TabsContent
    v-if="parent && value !== undefined"
    :value="value"
    :data-duxt-tab-panel="label ?? ''"
    :data-duxt-selected="parent?.active?.value === value ? '' : undefined"
    class="pt-2 focus-visible:outline-none [&>*:last-child]:mb-0"
  >
    <slot />
  </TabsContent>
  <div v-else><slot /></div>
</template>
