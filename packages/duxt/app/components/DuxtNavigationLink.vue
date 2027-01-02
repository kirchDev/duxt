<script setup lang="ts">
import type { ContentNavigationItem } from '@nuxt/content';

// A leaf in the docs tree. Nested groups recurse back into DuxtNavigation, so
// a folder inside a folder keeps working without a second component.
const props = withDefaults(
  defineProps<{
    item: ContentNavigationItem;
    /** Its level in the tree, `1` at the top; deeper entries step in. */
    depth?: number;
  }>(),
  { depth: 1 }
);

const path = useDuxtPath();
const localeLink = useDuxtLink();

// A page's own icon, else the section's `pageIcon`, else the site's — see
// `resolvePageIcon`.
const duxt = useDuxtConfig();
// `sidebar.pageIcons: false` leaves the entries bare.
const iconOf = (item: ContentNavigationItem) =>
  duxt.sidebar?.pageIcons === false
    ? undefined
    : resolvePageIcon(item, menuLinks(duxt.sections ?? []), duxt.pageIcon);

// A decision record is read under its log, which stays the marked entry (#265).
// Selection keeps the same font weight so the title and badge keep their layout.
const active = computed(() => isCurrentEntry(props.item, path.value));

// Deeper entries step in on the same line; the step matches `DuxtNavigation`.
const indent = computed(() =>
  props.depth > 1
    ? { paddingInlineStart: `${0.5 + (props.depth - 1) * 0.875}rem` }
    : {}
);
</script>

<template>
  <!-- Only first-level entries light a segment of the group's line. Nested
       pages keep the active text or fill without adding another bar. -->
  <DuxtNavigation
    v-if="item.children?.length"
    :items="[item]"
    :depth="props.depth"
  />

  <NuxtLink
    v-else
    :to="localeLink(item.path)"
    :aria-current="path === item.path ? 'page' : active ? 'true' : undefined"
    :style="indent"
    class="-ms-px flex items-center gap-2 rounded-e-md border-s px-2 py-(--duxt-nav-padding) leading-5 transition-colors"
    :class="[
      active
        ? 'duxt-active-item'
        : 'text-muted-foreground hover:bg-accent hover:text-foreground',
      active && props.depth === 1 ? 'border-primary' : 'border-transparent'
    ]"
  >
    <Icon v-if="iconOf(item)" :name="iconOf(item)!" class="size-4 shrink-0" />
    <DuxtNavigationTitle :text="item.title" :since="item.since" />
  </NuxtLink>
</template>
