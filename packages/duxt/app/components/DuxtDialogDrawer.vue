<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core';
import { DrawerClose, DrawerTrigger } from 'vaul-vue';
import { DialogClose, DialogTrigger } from 'reka-ui';

/**
 * One overlay that is a centred dialog on a wide screen and a drawer pulled up
 * from the bottom edge on a narrow one, where a dialog leaves the thumb a long
 * way from its controls. The content is written once, the slots say where it
 * goes, and the open state is a `v-model` either way. A `media` slot puts a
 * picture above the title, edge to edge in the dialog.
 */
const props = withDefaults(
  defineProps<{
    title: string;
    description?: string;
    /** From which width on it is a dialog. */
    breakpoint?: string;
    contentClass?: string;
  }>(),
  {
    description: undefined,
    breakpoint: '(min-width: 40rem)',
    contentClass: 'sm:max-w-lg'
  }
);

const open = defineModel<boolean>('open', { default: false });

// Server-rendered as the dialog: nothing of it is visible until it opens, and
// by then the client knows which one it is.
const wide = useMediaQuery(props.breakpoint, { ssrWidth: 1024 });
</script>

<template>
  <UiDialog v-if="wide" v-model:open="open">
    <DialogTrigger as-child>
      <slot name="trigger" />
    </DialogTrigger>
    <UiDialogContent :class="contentClass">
      <div
        v-if="$slots.media"
        class="-mx-6 -mt-6 overflow-hidden rounded-t-lg border-b"
      >
        <slot name="media" />
      </div>
      <UiDialogHeader>
        <UiDialogTitle>{{ title }}</UiDialogTitle>
        <UiDialogDescription v-if="description">
          {{ description }}
        </UiDialogDescription>
      </UiDialogHeader>
      <slot v-if="$slots.default" :close="DialogClose" />
      <UiDialogFooter v-if="$slots.footer">
        <slot name="footer" :close="DialogClose" />
      </UiDialogFooter>
    </UiDialogContent>
  </UiDialog>

  <UiDrawer v-else v-model:open="open">
    <DrawerTrigger as-child>
      <slot name="trigger" />
    </DrawerTrigger>
    <UiDrawerContent>
      <div
        v-if="$slots.media"
        class="mx-4 mt-4 overflow-hidden rounded-lg border"
      >
        <slot name="media" />
      </div>
      <UiDrawerHeader class="text-start">
        <UiDrawerTitle>{{ title }}</UiDrawerTitle>
        <UiDrawerDescription v-if="description">
          {{ description }}
        </UiDrawerDescription>
      </UiDrawerHeader>
      <div v-if="$slots.default" class="overflow-y-auto px-4">
        <slot :close="DrawerClose" />
      </div>
      <UiDrawerFooter v-if="$slots.footer">
        <slot name="footer" :close="DrawerClose" />
      </UiDrawerFooter>
    </UiDrawerContent>
  </UiDrawer>
</template>
