<script setup lang="ts">
import type { DuxtTocLink } from '@duxt/utils/page-controls';
// Under the header below `xl`, where the contents column is gone: where the
// reader is in the article, and the way to the rest of it. It names the heading
// being read, not the section or the version — the page title and the sheet
// already say those, and a bar that repeats them tells the reader nothing new.
// A page without headings has nothing to say here and draws no bar; the sheet
// still holds the section and the version.
const props = defineProps<{ links: DuxtTocLink[] }>();

const duxt = useDuxtConfig();
const { t } = useI18n();

const flat = computed(() => {
  const walk = (links: DuxtTocLink[], depth: number): [DuxtTocLink, number][] =>
    links.flatMap((link) => [
      [link, depth] as [DuxtTocLink, number],
      ...walk(link.children ?? [], depth + 1)
    ]);
  return walk(props.links, 0);
});

const ids = computed(() => flat.value.map(([link]) => link.id));
const active = useActiveHeading(ids, duxt.toc?.scrollOffset);

// Before the first measurement — on the server and in the first paint — the
// first heading stands in: it is what `useActiveHeading` answers at the top of
// the page, so nothing moves on hydration.
const heading = computed(
  () =>
    flat.value.find(([link]) => link.id === active.value)?.[0] ??
    flat.value[0]?.[0]
);
</script>

<template>
  <!-- Pinned under the header (its 3.5rem and border) while the article
       scrolls. Full-bleed against the column's own padding below `md`, where
       the article is the whole width. -->
  <div
    v-if="flat.length"
    data-duxt-context-bar
    class="sticky top-[calc(3.5rem+1px+var(--duxt-announcement-height))] z-40 -mx-4 -mt-8 mb-6 border-b bg-background/95 backdrop-blur-md lg:top-[calc(var(--duxt-header-offset)-0.25rem+1px)] lg:z-30 xl:hidden"
  >
    <UiDropdownMenu>
      <UiDropdownMenuTrigger as-child>
        <button
          type="button"
          data-duxt-context-toc
          class="flex min-h-11 w-full cursor-pointer items-center gap-2 px-4 py-2 text-start text-sm transition-colors hover:bg-accent data-[state=open]:bg-accent"
          :aria-label="`${t('duxt.toc.title')}: ${heading?.text ?? ''}`"
        >
          <Icon
            name="lucide:list"
            class="size-4 shrink-0 text-muted-foreground"
          />
          <span class="shrink-0 text-muted-foreground">
            {{ t('duxt.toc.title') }}
          </span>
          <Icon
            name="lucide:chevron-right"
            class="size-3.5 shrink-0 text-muted-foreground/70 rtl:-scale-x-100"
          />
          <span
            data-duxt-context-heading
            class="min-w-0 font-medium [overflow-wrap:anywhere]"
            ><DuxtBidi :text="heading?.text"
          /></span>
          <Icon
            name="lucide:chevron-down"
            class="ms-auto size-4 shrink-0 text-muted-foreground"
          />
        </button>
      </UiDropdownMenuTrigger>

      <!-- As wide as the bar that opened it: the bar is the whole row, so a
           narrow menu at one end of it would point nowhere in particular. -->
      <UiDropdownMenuContent
        align="start"
        :side-offset="0"
        class="max-h-[min(24rem,var(--reka-dropdown-menu-content-available-height))] w-(--reka-dropdown-menu-trigger-width) overflow-y-auto rounded-t-none"
      >
        <UiDropdownMenuItem
          v-for="[link, depth] in flat"
          :key="link.id"
          as-child
        >
          <a
            :href="`#${link.id}`"
            :aria-current="link.id === heading?.id ? 'location' : undefined"
            class="[overflow-wrap:anywhere] aria-[current]:bg-accent aria-[current]:font-medium"
            :style="{ paddingInlineStart: `${0.5 + depth * 0.75}rem` }"
            ><DuxtBidi :text="link.text"
          /></a>
        </UiDropdownMenuItem>
      </UiDropdownMenuContent>
    </UiDropdownMenu>

    <DuxtProgress inline />
  </div>
</template>
