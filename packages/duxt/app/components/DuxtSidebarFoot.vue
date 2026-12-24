<script setup lang="ts">
// The layer's version at the foot of a sidebar column (#239), beside the
// navigation it describes rather than at the bottom of the page. Its own
// component because more than one column draws it: the docs sidebar, and a
// layout's own column such as the wiki's. A layout that draws it provides
// `duxtSidebarFootKey`, and the footer then leaves its own line out.
const duxt = useDuxtConfig();
const attribution = useDuxtAttributionLink(duxt);
const shown = computed(() => sidebarShowsVersion(duxt));
</script>

<template>
  <!-- Pinned: placed outside the column's scrolling box, so a long tree never
       scrolls it away. No rule of its own: it takes the footer row's height
       (a transparent border and the same padding), so at the end of the page
       it sits on the footer's line. -->
  <p
    v-if="shown"
    data-duxt-sidebar-foot
    class="shrink-0 border-t border-transparent pe-2 py-5 text-center text-sm leading-5 text-muted-foreground"
  >
    <!-- The phrase the footer uses, whole as the link for the footer's
         reason. A real non-breaking space, for the footer's reason too: Vue's `condense`
         drops a whitespace-only text node with a newline in it, and a version
         belongs to the name it follows. -->
    <NuxtLink
      :to="attribution.to"
      :external="attribution.external"
      :target="attribution.external ? '_blank' : undefined"
      :rel="attribution.external ? 'noopener' : undefined"
      class="transition-colors hover:text-foreground"
      @click="attribution.onClick?.($event)"
      >{{ $t('duxt.footer.poweredBy') }}&nbsp;<span
        class="font-medium text-foreground"
        >duxt</span
      >&nbsp;<span class="font-mono">v{{ duxt.layerVersion }}</span></NuxtLink
    >
  </p>
</template>
