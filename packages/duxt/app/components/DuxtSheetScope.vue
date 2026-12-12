<script setup lang="ts">
import type { ContentNavigationItem } from '@nuxt/content';
// The reader's scope in the mobile sheet (#197): the edition and the version
// to switch (#194), then the tree of the section being read — what the
// sidebar holds from `lg` up.
defineProps<{
  items: ContentNavigationItem[];
  groups: { section: DuxtReadonlySection; items: ContentNavigationItem[] }[];
  current?: DuxtReadonlySection;
  collapsible: boolean;
  switchable: boolean;
}>();

const { options: editions } = useDuxtEdition();
</script>

<template>
  <div data-duxt-sheet-scope>
    <div v-if="editions.length > 1" class="mb-4">
      <DuxtEditionSwitch />
    </div>

    <div v-if="switchable" class="mb-4">
      <DuxtVersion variant="block" />
    </div>

    <p
      class="mb-2 px-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
    >
      {{ $t('duxt.nav.pages') }}
    </p>

    <!-- No `label`, so no second "Documentation" landmark: the sheet is a
         dialog with its own name, and the sidebar copy of this tree already
         carries the one on the page. -->
    <DuxtSidebarTree
      :items="items"
      :groups="groups"
      :current="current"
      :collapsible="collapsible"
    />
  </div>
</template>
