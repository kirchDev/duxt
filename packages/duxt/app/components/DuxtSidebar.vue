<script setup lang="ts">
// The sidebar: a head with the controls that decide which tree the reader is
// in — the section, search, the version — and the tree under it. The head
// stays put while the tree scrolls, so the controls are never scrolled away
// from the tree they change.
const props = defineProps<{ label?: string }>();

const { data: navigation } = await useDuxtNavigation();
const { items, groups, picker, current, collapsible, controls } =
  useDuxtSidebar(navigation);
// The editions this page is in (#194), above the version: an edition has
// versions of its own.
const { options: editions } = useDuxtEdition();
const duxt = useDuxtConfig();
const { sources, switchable } = useDuxtVersion();
// Keep the head's version row on sections without choices on a versioned site.
const reserveVersion = computed(() =>
  sources.value.some(
    (source) =>
      (source.version || duxt.versions?.length) &&
      versionChoices(sources.value, source, duxt.versions).length > 1
  )
);
</script>

<template>
  <!-- One landmark for the whole column, head included: the version and the
       picker are navigation too, and content outside every landmark is lost
       to a screen reader's landmark list. -->
  <nav
    data-duxt-sidebar
    class="flex h-full min-h-0 flex-col"
    :aria-label="props.label || undefined"
  >
    <div
      v-if="picker.length || controls || editions.length > 1"
      data-duxt-sidebar-head
      class="flex shrink-0 flex-col gap-2 pe-2 pb-3"
    >
      <DuxtSectionPicker v-if="picker.length" :sections="picker" :current />

      <DuxtEditionSwitch />

      <template v-if="controls">
        <DuxtSearch />

        <div
          v-if="switchable || reserveVersion"
          data-duxt-sidebar-version
          :aria-hidden="!switchable || undefined"
          :class="{ 'h-8': !switchable }"
        >
          <DuxtVersion v-if="switchable" variant="block" />
        </div>
      </template>
    </div>

    <div
      data-duxt-sidebar-tree
      class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto pe-2"
      :class="{
        'border-t pt-3': picker.length || controls || editions.length > 1
      }"
    >
      <DuxtSidebarTree
        :items="items"
        :groups="groups"
        :current="current"
        :collapsible="collapsible"
      />
    </div>

    <!-- The layer's version at the foot of the column (#239), at its bottom
         because the tree above takes the rest of the height. The footer
         leaves its own line out where this one is drawn. -->
    <DuxtSidebarFoot />
  </nav>
</template>
