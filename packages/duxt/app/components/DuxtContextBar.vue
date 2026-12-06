<script setup lang="ts">
import type { DuxtTocLink } from '@duxt/utils/page-controls';
// Under the header below `lg`, where the sidebar head is gone (#197): the
// reader's scope on the left — section and version, opening the sheet on
// them — and "On this page" on the right. A page without a scope (the
// landing page, a page outside every section) draws no bar. From `lg` to `xl`
// the sidebar is back but the contents column is not, so the bar stays with the
// contents alone.
const props = defineProps<{ links: DuxtTocLink[] }>();

const { data: navigation } = await useDuxtNavigation();
const { label, current } = useDuxtScope(navigation);
const { openScope } = useDuxtSheet();

const flat = computed(() => {
  const walk = (links: DuxtTocLink[], depth: number): [DuxtTocLink, number][] =>
    links.flatMap((link) => [
      [link, depth] as [DuxtTocLink, number],
      ...walk(link.children ?? [], depth + 1)
    ]);
  return walk(props.links, 0);
});
</script>

<template>
  <!-- Pinned under the header (its 3.5rem and border) while the article
       scrolls. Full-bleed against the column's own padding below `md`, where
       the article is the whole width. -->
  <div
    v-if="label"
    data-duxt-context-bar
    class="sticky top-[calc(3.5rem+1px)] z-40 -mx-4 -mt-8 mb-6 flex items-center gap-2 border-b bg-background/95 px-4 py-2 backdrop-blur-md lg:top-[calc(var(--duxt-header-offset)-0.25rem+1px)] lg:z-30 xl:hidden"
    :class="{ 'lg:hidden': !flat.length }"
  >
    <button
      type="button"
      data-duxt-context-scope
      class="flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm font-medium transition-colors hover:bg-accent lg:hidden"
      :aria-label="`${$t('duxt.nav.open')}: ${label}`"
      @click="openScope"
    >
      <Icon
        v-if="current?.icon"
        :name="current.icon"
        class="size-4 shrink-0 text-muted-foreground"
      />
      <span class="min-w-0 [overflow-wrap:anywhere]">{{ label }}</span>
      <Icon
        name="lucide:chevrons-up-down"
        class="size-3.5 shrink-0 text-muted-foreground"
      />
    </button>

    <UiDropdownMenu v-if="flat.length">
      <UiDropdownMenuTrigger as-child>
        <button
          type="button"
          data-duxt-context-toc
          class="ms-auto flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          {{ $t('duxt.toc.title') }}
          <Icon name="lucide:chevron-down" class="size-3.5" />
        </button>
      </UiDropdownMenuTrigger>

      <UiDropdownMenuContent
        align="end"
        class="max-h-[min(24rem,var(--reka-dropdown-menu-content-available-height))] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto"
      >
        <UiDropdownMenuItem
          v-for="[link, depth] in flat"
          :key="link.id"
          as-child
        >
          <a
            :href="`#${link.id}`"
            class="[overflow-wrap:anywhere]"
            :style="{ paddingInlineStart: `${0.5 + depth * 0.75}rem` }"
            >{{ link.text }}</a
          >
        </UiDropdownMenuItem>
      </UiDropdownMenuContent>
    </UiDropdownMenu>
  </div>
</template>
