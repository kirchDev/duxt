<script lang="ts" setup>
import type { DialogContentEmits, DialogContentProps } from 'reka-ui';
import type { HTMLAttributes } from 'vue';
import { reactiveOmit } from '@vueuse/core';
import { useForwardPropsEmits } from 'reka-ui';
import { DrawerContent, DrawerPortal } from 'vaul-vue';
import { cn } from '@duxt/lib/utils';
import DrawerOverlay from './DrawerOverlay.vue';

defineOptions({ inheritAttrs: false });

const props = defineProps<
  DialogContentProps & {
    class?: HTMLAttributes['class'];
    overlayClass?: HTMLAttributes['class'];
  }
>();
const emits = defineEmits<DialogContentEmits>();

const delegatedProps = reactiveOmit(props, 'class', 'overlayClass');
const forwardedProps = useForwardPropsEmits(delegatedProps, emits);
</script>

<template>
  <DrawerPortal>
    <DrawerOverlay :class="overlayClass" />
    <DrawerContent
      v-bind="{ ...$attrs, ...forwardedProps }"
      :class="
        cn(
          'fixed inset-x-0 bottom-0 z-50 mt-24 flex h-auto flex-col rounded-t-[10px] border bg-background',
          props.class
        )
      "
    >
      <div
        data-slot="drawer-handle"
        class="mx-auto mt-4 h-2 w-[100px] shrink-0 rounded-full bg-muted"
      />
      <slot />
    </DrawerContent>
  </DrawerPortal>
</template>
