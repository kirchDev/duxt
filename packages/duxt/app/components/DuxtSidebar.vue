<script setup lang="ts">
// The sidebar: a head with the controls that decide which tree the reader is
// in — the section, search, the version — and the tree under it. The head
// stays put while the tree scrolls, so the controls are never scrolled away
// from the tree they change.
const props = defineProps<{ label?: string }>();

const { data: navigation } = await useDuxtNavigation();
const { items, groups, picker, current, collapsible, controls, poweredBy } =
  useDuxtSidebar(navigation);
const duxt = useDuxtConfig();
// The editions this page is in (#194), above the version: an edition has
// versions of its own.
const { options: editions } = useDuxtEdition();
// The version picker only where choosing one changes what is read (#220). An
// unversioned section — the releases, a changelog, a reference with a single
// version — showed the site's version with nothing to pick, and a picker on
// the list of releases reads as "which version of the releases". The mobile
// sheet already asks the same question.
const { switchable } = useDuxtVersion();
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
      class="flex shrink-0 flex-col gap-2 pe-2 pb-4"
    >
      <DuxtSectionPicker v-if="picker.length" :sections="picker" :current />

      <DuxtEditionSwitch />

      <template v-if="controls">
        <DuxtSearch />

        <div v-if="switchable" data-duxt-sidebar-version>
          <DuxtVersion variant="block" />
        </div>
      </template>
    </div>

    <div
      data-duxt-sidebar-tree
      class="min-h-0 flex-1 overflow-y-auto pe-2"
      :class="{
        'border-t pt-4': picker.length || controls || editions.length > 1
      }"
    >
      <DuxtSidebarTree
        :items="items"
        :groups="groups"
        :current="current"
        :collapsible="collapsible"
      />
    </div>

    <!-- The layer's version at the foot of the column (#239), beside the
         navigation it describes rather than at the bottom of the page. Pinned
         like the head: outside the scrolling box, so a long tree never scrolls
         it away, and at the column's bottom, because the tree above takes the
         rest of its height. The footer leaves its own line out where this one is drawn;
         `sidebar.poweredBy: false` drops this one alone. -->
    <p
      v-if="poweredBy"
      data-duxt-sidebar-foot
      class="shrink-0 border-t pe-2 pt-3 text-xs text-muted-foreground"
    >
      <!-- A real non-breaking space, for the footer's reason: Vue's
           `condense` drops a whitespace-only text node with a newline in it,
           and a version belongs to the name it follows. -->
      <a
        :href="duxt.layerRepository"
        target="_blank"
        rel="noopener"
        class="px-2 transition-colors hover:text-foreground"
        ><span class="font-medium text-foreground">duxt</span>&nbsp;<span
          class="font-mono"
          >v{{ duxt.layerVersion }}</span
        ></a
      >
    </p>
  </nav>
</template>
