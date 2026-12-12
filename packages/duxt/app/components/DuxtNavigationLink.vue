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
const active = computed(() => isCurrentEntry(props.item, path.value));

// Deeper entries step in on the same line; the step matches `DuxtNavigation`.
const indent = computed(() =>
  props.depth > 1
    ? { paddingInlineStart: `${0.5 + (props.depth - 1) * 0.875}rem` }
    : {}
);
</script>

<template>
  <!-- An entry lies on its level's line with a segment of its own, the way
       the contents list draws one: transparent, so the muted line shows
       through, and `primary` on the current page (#239). -->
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
    class="-ms-px flex items-center gap-2 rounded-e-md border-s px-2 py-1.5 leading-5 transition-colors hover:bg-accent"
    :class="[
      active
        ? 'font-medium text-primary'
        : 'text-muted-foreground hover:text-foreground',
      // Only the first level lies on the group's line; deeper levels step in
      // without one, and colour alone marks the current page.
      props.depth > 1
        ? 'border-transparent'
        : active
          ? 'border-primary'
          : 'border-transparent'
    ]"
  >
    <Icon v-if="iconOf(item)" :name="iconOf(item)!" class="size-4 shrink-0" />
    <!-- Truncated, not wrapped, and the reason is the active state: `font-medium`
         is wider than the same string at normal weight, so an entry that fitted
         on one line reflowed onto two the moment it became the current page and
         the whole sidebar shifted under the pointer. One line per entry makes the
         weight change invisible to the layout. The `title` keeps the full text
         reachable for the handful of entries long enough to be cut. -->
    <span class="truncate" :title="item.title">{{ item.title }}</span>
    <Since
      v-if="typeof item.since === 'string'"
      :version="item.since"
      :inline="false"
      class="ms-auto"
    />
  </NuxtLink>
</template>
