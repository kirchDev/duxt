<script setup lang="ts">
// The path from the section down to this page, so a deep page says where it
// sits without the reader consulting the sidebar.
//
// Rendered even when it holds a single entry — a section root, where the trail
// is just the section itself. The redundancy is real (the section tab above is
// already marked active, and the H1 below repeats the word) but it buys
// something worth more: the heading sits at the same height on every page.
// Showing it only where it has two entries made the title jump as the reader
// moved between a section root and a page inside it. nuxt.com makes the same
// trade, and prints the section above the title even where it matches it.
//
// The trail itself is computed in `useDuxtBreadcrumb`, because the page emits
// the same one as BreadcrumbList JSON-LD.
const props = defineProps<{ path: string }>();

const localeLink = useDuxtLink();
const trail = await useDuxtBreadcrumb(() => props.path);

const isParent = (item: { path?: string }) =>
  Boolean(item.path) &&
  item.path !== props.path &&
  isInside(props.path, item.path!);
</script>

<template>
  <UiBreadcrumb v-if="trail.length" :aria-label="$t('duxt.nav.breadcrumb')">
    <UiBreadcrumbList>
      <template v-for="(item, index) in trail" :key="item.path">
        <UiBreadcrumbItem>
          <!-- The last crumb is the page itself, except where the page is in
               no tree: a record with `navigation: false` ends at its log, and
               that has to lead somewhere. -->
          <UiBreadcrumbPage v-if="index === trail.length - 1 && !isParent(item)"
            ><DuxtBidi :text="item.title"
          /></UiBreadcrumbPage>
          <UiBreadcrumbLink v-else as-child>
            <NuxtLink :to="localeLink(item.path)"
              ><DuxtBidi :text="item.title"
            /></NuxtLink>
          </UiBreadcrumbLink>
        </UiBreadcrumbItem>
        <UiBreadcrumbSeparator v-if="index < trail.length - 1" />
      </template>
    </UiBreadcrumbList>
  </UiBreadcrumb>
</template>
