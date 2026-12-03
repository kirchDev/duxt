<script setup lang="ts">
import { TabsContent } from 'reka-ui';
import type { DuxtTabGroupContext } from './TabGroup.vue';

/**
 * One panel of a `::tab-group` block. A tab the group can see — its own child,
 * or one under a fragment or a native element — is handed its value by the
 * group (`duxtTabValueKey`), the one its trigger was built with. One inside a
 * component is handed nothing and gets a value of its own. Either way it
 * registers while it is rendered and leaves when it is unmounted, so once the
 * app runs the group's triggers are exactly the panels that exist.
 */
const props = defineProps<{ label?: string }>();

const parent = inject<DuxtTabGroupContext | undefined>('duxt-tabs', undefined);
const handed = inject(duxtTabValueKey, undefined);
// What this panel holds is not the group's to hand a value to: a tab inside
// it (without a group between) gets its own.
provide(duxtTabValueKey, undefined);
const value = parent?.register(props.label ?? '', handed) ?? handed ?? 'tab-0';
onBeforeUnmount(() => parent?.unregister(value));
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
