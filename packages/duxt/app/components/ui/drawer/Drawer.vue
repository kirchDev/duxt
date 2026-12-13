<script lang="ts" setup>
import { DrawerRoot } from 'vaul-vue';

// Props and events pass straight through to vaul's root. Declaring them as
// `defineProps<DrawerRootProps>()`, as the registry does, does not compile:
// Vue's SFC compiler cannot resolve vaul's prop type from its declarations.
defineOptions({ inheritAttrs: false });
</script>

<template>
  <DrawerRoot v-bind="$attrs">
    <slot />
  </DrawerRoot>
</template>
