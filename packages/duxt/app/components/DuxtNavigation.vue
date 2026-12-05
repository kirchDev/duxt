<script setup lang="ts">
import type { ContentNavigationItem } from '@nuxt/content';

// The docs tree. Groups collapse, and the group holding the current page opens
// on every navigation — not only on first render.
//
// `label` decides whether this instance is a LANDMARK. Only the outermost one
// is: the component recurses into itself for nested folders, and the mobile
// sheet renders a second copy of the whole tree, so a `<nav>` on every instance
// put several landmarks with one name on the page — an axe `landmark-unique`
// failure, and a screen-reader landmark list with the same entry three times.
// Without a label it renders the list alone, which is what a nested group and a
// sheet that already names itself both want.
const props = withDefaults(
  defineProps<{
    items: ContentNavigationItem[];
    label?: string;
    /**
     * `false` draws this level's folders as open headings with nothing to
     * fold — `duxt.sidebar.collapsible` where the folders are the groups.
     * Folders further down still fold.
     */
    collapsible?: boolean;
  }>(),
  { collapsible: true }
);

const path = useDuxtPath();

// A page's own icon, else the section's `pageIcon`, else the site's — see
// `resolvePageIcon`.
const duxt = useDuxtConfig();
const iconOf = (item: ContentNavigationItem) =>
  resolvePageIcon(item, menuLinks(duxt.sections ?? []), duxt.pageIcon);

const contains = (item: ContentNavigationItem): boolean =>
  path.value === item.path ||
  Boolean(item.children?.some((child) => contains(child)));

// `default-open` is the INITIAL state of an uncontrolled collapsible: read once
// and never again, so arriving in a collapsed group by search, a deep link or
// the back button left it shut. The open state therefore belongs to the route:
// every arrival opens the folder holding the page and folds the others, the
// rule section groups follow too. What the reader folds or opens by hand holds
// until the next arrival.
const open = ref<Record<string, boolean>>({});

watch(
  [path, () => props.items],
  () => {
    open.value = Object.fromEntries(
      props.items
        .filter((item) => item.path && contains(item))
        .map((item) => [item.path!, true])
    );
  },
  { immediate: true }
);

function isOpen(item: ContentNavigationItem) {
  return open.value[item.path ?? ''] ?? false;
}

function setOpen(item: ContentNavigationItem, value: boolean) {
  open.value[item.path ?? ''] = value;
}
</script>

<template>
  <component
    :is="label ? 'nav' : 'div'"
    class="text-[13px]"
    :aria-label="label || undefined"
  >
    <ul class="space-y-0.5">
      <!-- `data-duxt-navigation-folder` and `-title` mark a folder and its
           own label, so a check can read the tree as drawn (#223). -->
      <li
        v-for="item in items"
        :key="item.path"
        :data-duxt-navigation-folder="item.children?.length ? '' : undefined"
      >
        <template v-if="item.children?.length && !props.collapsible">
          <p
            data-duxt-navigation-heading
            class="flex items-center gap-2 px-2 py-1.5 font-medium text-foreground"
          >
            <Icon
              v-if="iconOf(item)"
              :name="iconOf(item)!"
              class="size-4 text-muted-foreground"
            />
            <span
              data-duxt-navigation-title
              class="truncate"
              :title="item.title"
              >{{ item.title }}</span
            >
          </p>
          <ul class="mt-0.5 ms-3.5 space-y-0.5 border-s ps-2.5">
            <li v-for="child in item.children" :key="child.path">
              <DuxtNavigationLink :item="child" />
            </li>
          </ul>
        </template>

        <UiCollapsible
          v-else-if="item.children?.length"
          :open="isOpen(item)"
          @update:open="(value) => setOpen(item, value)"
        >
          <UiCollapsibleTrigger
            class="group flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 font-medium text-foreground transition-colors hover:bg-accent"
          >
            <Icon
              v-if="iconOf(item)"
              :name="iconOf(item)!"
              class="size-4 text-muted-foreground"
            />
            <span data-duxt-navigation-title class="truncate">{{
              item.title
            }}</span>
            <Icon
              name="lucide:chevron-right"
              class="ms-auto size-3.5 text-muted-foreground transition-transform group-data-[state=open]:rotate-90"
            />
          </UiCollapsibleTrigger>

          <UiCollapsibleContent>
            <ul class="mt-0.5 ms-3.5 space-y-0.5 border-s ps-2.5">
              <li v-for="child in item.children" :key="child.path">
                <DuxtNavigationLink :item="child" />
              </li>
            </ul>
          </UiCollapsibleContent>
        </UiCollapsible>

        <DuxtNavigationLink v-else :item="item" />
      </li>
    </ul>
  </component>
</template>
