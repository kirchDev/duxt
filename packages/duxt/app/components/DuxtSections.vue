<script setup lang="ts">
// A row of the top-level sections, each an entry point into a part of the
// tree. The layer's own layouts no longer draw it — the sections live in the
// sidebar (`duxt.sidebar.sections`) — but a layout of the site's may still
// place it, and the wiki layout does.
const path = useDuxtPath();
const localeLink = useDuxtLink();

// Whether the row shows at all is shared with the layouts, which offset their
// sticky columns by the header this row is part of — see `useDuxtSectionRow`.
const { sections, lookup, visible } = useDuxtSectionRow();

/**
 * ONE entry is lit, never two — see `currentSection`. An area whose parts nest
 * (`/demo` and `/demo/api`) had both chips marked, and a row that says the
 * reader is in two places at once says nothing.
 */
const active = computed(() => currentSection(sections.value, lookup.value));

function isActive(section: DuxtReadonlySection) {
  return Boolean(active.value && entryKey(active.value) === entryKey(section));
}

function entryKey(section: DuxtReadonlySection) {
  return section.to ?? asText(section.label);
}

/**
 * A section is rarely the page itself — it is the branch the page sits in. So
 * the exact match announces `page` and an ancestor announces `true`, which is
 * the distinction `aria-current` exists to make.
 */
function current(section: DuxtReadonlySection) {
  if (!isActive(section)) return undefined;
  return path.value === section.to ? 'page' : 'true';
}

function chip(section: DuxtReadonlySection) {
  return isActive(section)
    ? 'bg-accent font-medium text-foreground'
    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground';
}
</script>

<template>
  <!-- Hidden below lg: the mobile sheet lists the same sections, and a row
       that scrolls sideways under the header is worse than no row. -->
  <!-- `top-14` is one pixel short: the header is h-14 PLUS its own border-b,
       so the row parked over that border and the two swapped places by a pixel
       as the browser rounded the scroll offset. -->
  <div
    v-if="visible"
    class="sticky top-[calc(3.5rem+1px+var(--duxt-announcement-height))] z-40 hidden border-b bg-background/95 backdrop-blur-md lg:block"
  >
    <nav
      class="mx-auto flex max-w-(--duxt-container-width) items-center gap-1 overflow-x-auto px-4 lg:px-8"
      :aria-label="$t('duxt.nav.sections')"
    >
      <template v-for="section in sections" :key="entryKey(section)">
        <DuxtNavigationMenu
          v-if="section.children?.length"
          :link="section"
          align="start"
        >
          <button
            type="button"
            class="my-1.5 flex shrink-0 cursor-pointer items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors"
            :class="chip(section)"
          >
            <Icon v-if="section.icon" :name="section.icon" class="size-4" />
            <span
              class="inline-flex flex-col after:invisible after:h-0 after:overflow-hidden after:font-medium after:content-[attr(data-label)]"
              :data-label="section.label"
              ><DuxtBidi :text="section.label"
            /></span>
            <Icon name="lucide:chevron-down" class="size-3.5 opacity-60" />
          </button>
        </DuxtNavigationMenu>

        <NuxtLink
          v-else
          :to="localeLink(section.to)"
          :aria-current="current(section)"
          class="my-1.5 flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors"
          :class="chip(section)"
        >
          <Icon v-if="section.icon" :name="section.icon" class="size-4" />
          <!-- The lit chip is `font-medium`, which is wider than the regular
               weight, so every chip after it shifted sideways on each navigation.
               The invisible zero-height `::after` carries the label at the medium
               weight and reserves that width whether the chip is lit or not. A
               pseudo-element rather than a second span, so `textContent` stays the
               label once and `visibility: hidden` keeps it out of the name. -->
          <span
            class="inline-flex flex-col after:invisible after:h-0 after:overflow-hidden after:font-medium after:content-[attr(data-label)]"
            :data-label="section.label"
            ><DuxtBidi :text="section.label"
          /></span>
        </NuxtLink>
      </template>
    </nav>
  </div>
</template>
