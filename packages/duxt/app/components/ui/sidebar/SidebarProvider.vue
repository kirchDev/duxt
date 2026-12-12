<script setup lang="ts">
import type { HTMLAttributes, Ref } from 'vue';
import { defaultDocument, useMediaQuery, useVModel } from '@vueuse/core';
import { TooltipProvider } from 'reka-ui';
import { computed, ref, watch } from 'vue';
import { cn } from '@duxt/lib/utils';
import {
  provideSidebarContext,
  SIDEBAR_COOKIE_MAX_AGE,
  SIDEBAR_COOKIE_NAME,
  SIDEBAR_WIDTH,
  SIDEBAR_WIDTH_ICON
} from './utils';

const props = withDefaults(
  defineProps<{
    defaultOpen?: boolean;
    open?: boolean;
    class?: HTMLAttributes['class'];
    /**
     * Below what the sidebar is a sheet. Upstream's 768px, unless the layout
     * hides its column at another width: the two have to agree, or between them
     * there is neither a column nor a way to open the sheet.
     */
    mobileQuery?: string;
  }>(),
  {
    defaultOpen: !defaultDocument?.cookie.includes(
      `${SIDEBAR_COOKIE_NAME}=false`
    ),
    open: undefined,
    mobileQuery: '(max-width: 768px)'
  }
);

const emits = defineEmits<{
  'update:open': [open: boolean];
}>();

const isMobile = useMediaQuery(() => props.mobileQuery);
const openMobile = ref(false);

// A window widened past the breakpoint has no sheet left to show: closed, so
// it does not reappear the moment the window narrows again.
watch(isMobile, (mobile) => {
  if (!mobile) openMobile.value = false;
});

const open = useVModel(props, 'open', emits, {
  defaultValue: props.defaultOpen ?? false,
  passive: (props.open === undefined) as false
}) as Ref<boolean>;

function setOpen(value: boolean) {
  open.value = value; // emits('update:open', value)

  // This sets the cookie to keep the sidebar state.
  document.cookie = `${SIDEBAR_COOKIE_NAME}=${open.value}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`;
}

function setOpenMobile(value: boolean) {
  openMobile.value = value;
}

// Helper to toggle the sidebar.
function toggleSidebar() {
  return isMobile.value
    ? setOpenMobile(!openMobile.value)
    : setOpen(!open.value);
}

// Upstream binds `⌘/Ctrl+B` here. It is gone deliberately: a global key
// registered by a primitive is one `useDuxtShortcuts()` does not know about, so
// the sheet cannot list it, the documentation cannot describe it and
// `shortcuts.singleCharacter` cannot switch it off — a shortcut that works and
// that nobody can find. `SidebarTrigger` is how the sidebar is toggled; a site
// that wants a key for it declares one the same way the layer does.

// We add a state so that we can do data-state="expanded" or "collapsed".
// This makes it easier to style the sidebar with Tailwind classes.
const state = computed(() => (open.value ? 'expanded' : 'collapsed'));

provideSidebarContext({
  state,
  open,
  setOpen,
  isMobile,
  openMobile,
  setOpenMobile,
  toggleSidebar
});
</script>

<template>
  <TooltipProvider :delay-duration="0">
    <div
      data-slot="sidebar-wrapper"
      :style="{
        '--sidebar-width': SIDEBAR_WIDTH,
        '--sidebar-width-icon': SIDEBAR_WIDTH_ICON
      }"
      :class="
        cn(
          'group/sidebar-wrapper has-data-[variant=inset]:bg-sidebar flex min-h-svh w-full',
          props.class
        )
      "
      v-bind="$attrs"
    >
      <slot />
    </div>
  </TooltipProvider>
</template>
