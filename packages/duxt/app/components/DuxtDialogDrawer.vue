<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core';
import { DrawerClose, DrawerTrigger } from 'vaul-vue';
import { DialogClose, DialogTrigger } from 'reka-ui';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from '@duxt/components/ui/dialog';
import { DrawerDescription, DrawerTitle } from '@duxt/components/ui/drawer';
// Import the two sheet components directly so this chunk does not pull in the
// header and footer re-exported by the sheet barrel.
import Sheet from '@duxt/components/ui/sheet/Sheet.vue';
import SheetContent from '@duxt/components/ui/sheet/SheetContent.vue';

defineOptions({ inheritAttrs: false });

/**
 * A centred dialog or right-side sheet on wide screens, and a bottom drawer
 * on narrow screens. All presentations share the same slots and open model.
 */
const props = withDefaults(
  defineProps<{
    title: string;
    description?: string;
    /** Media query for the desktop presentation. */
    breakpoint?: string;
    desktop?: 'dialog' | 'sheet';
    contentClass?: string;
  }>(),
  {
    description: undefined,
    breakpoint: '(min-width: 40rem)',
    desktop: 'dialog',
    contentClass: 'sm:max-w-lg'
  }
);

const open = defineModel<boolean>('open', { default: false });

// Server-rendered in its desktop mode: nothing is visible until it opens, and
// by then the client knows which one it is.
const wide = useMediaQuery(props.breakpoint, { ssrWidth: 1024 });
const sheet = computed(() => props.desktop === 'sheet');

function focusDrawer(event: Event) {
  const content = event.target;
  if (
    content instanceof HTMLElement &&
    !content.contains(document.activeElement)
  )
    content.focus({ preventScroll: true });
}
</script>

<template>
  <component :is="sheet ? Sheet : Dialog" v-if="wide" v-model:open="open">
    <DialogTrigger v-if="$slots.trigger" as-child>
      <slot name="trigger" />
    </DialogTrigger>
    <component
      :is="sheet ? SheetContent : DialogContent"
      :class="[sheet && 'overflow-y-auto p-6', contentClass]"
      :show-close-button="!$slots.content"
      v-bind="sheet ? { ...$attrs, side: 'right' } : $attrs"
    >
      <slot
        name="content"
        :title="DialogTitle"
        :description="DialogDescription"
        :close="DialogClose"
      >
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
      </slot>
    </component>
  </component>

  <UiDrawer v-else v-model:open="open">
    <DrawerTrigger v-if="$slots.trigger" as-child>
      <slot name="trigger" />
    </DrawerTrigger>
    <UiDrawerContent v-bind="$attrs" @open-auto-focus="focusDrawer">
      <slot
        name="content"
        :title="DrawerTitle"
        :description="DrawerDescription"
        :close="DrawerClose"
      >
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
      </slot>
    </UiDrawerContent>
  </UiDrawer>
</template>
