<script lang="ts">
import type { ContentNavigationItem } from '@nuxt/content';
import type { InjectionKey, Ref } from 'vue';

/**
 * The open folders of one whole tree, shared by every instance drawing it.
 *
 * The component recurses through `DuxtNavigationLink`, one instance per
 * nested folder, so no single instance sees a folder's siblings — and the
 * accordion (#239) is a rule about siblings. The outermost instance owns the
 * state for the tree it was handed, which holds every level, and the nested
 * ones read and write it.
 */
interface DuxtNavigationTree {
  open: Ref<Record<string, boolean>>;
  /** A folder's parent folder, or `null` at the tree's top level. */
  parent: (path: string) => string | null | undefined;
  /** Whether the top level folds as an accordion too: `nested`. */
  nested: () => boolean;
}

const treeKey: InjectionKey<DuxtNavigationTree> = Symbol('duxt-navigation');
</script>

<script setup lang="ts">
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
    /**
     * The tree hangs under a group heading of the sidebar (#239): its
     * top-level entries are that group's children, drawn on the group's line,
     * and opening one of its folders folds the open sibling. Without it the
     * top-level folders are the groups themselves, drawn as headings.
     */
    nested?: boolean;
    /**
     * The level of the top entries, `1` at the top: a folder's entries are
     * drawn one level in. Set by the tree itself as it recurses.
     */
    depth?: number;
  }>(),
  { collapsible: true, nested: false, depth: 1 }
);

const path = useDuxtPath();

// A page's own icon, else the section's `pageIcon`, else the site's — see
// `resolvePageIcon`.
const duxt = useDuxtConfig();
const groupIcon = (item: ContentNavigationItem) =>
  resolvePageIcon(item, menuLinks(duxt.sections ?? []), duxt.pageIcon);
// `sidebar.pageIcons: false` leaves the entries bare; a group heading keeps
// its icon.
const iconOf = (item: ContentNavigationItem) =>
  isGroup(item) || duxt.sidebar?.pageIcons !== false
    ? groupIcon(item)
    : undefined;

const contains = (item: ContentNavigationItem): boolean =>
  isCurrentEntry(item, path.value) ||
  Boolean(item.children?.some((child) => contains(child)));

// Every level lies on the group's one line, the way the contents list nests
// (#239): a sub-level draws no line of its own, it only steps its entries
// further in. `depth` is the level of this instance's top entries.
const indent = (level: number) =>
  level > 1 ? { paddingInlineStart: `${0.5 + (level - 1) * 0.875}rem` } : {};

const inherited = inject(treeKey, null);
const tree = inherited ?? ownTree();
if (!inherited) provide(treeKey, tree);

// `default-open` is the INITIAL state of an uncontrolled collapsible: read once
// and never again, so arriving in a collapsed group by search, a deep link or
// the back button left it shut. The open state therefore belongs to the route:
// every arrival opens the folders holding the page and folds the others, the
// rule section groups follow too. What the reader folds or opens by hand holds
// until the next arrival.
function ownTree(): DuxtNavigationTree {
  const open = ref<Record<string, boolean>>({});
  const parents = computed(() => {
    const map = new Map<string, string | null>();
    const walk = (items: ContentNavigationItem[], parent: string | null) => {
      for (const item of items) {
        // The first holder of a path is the folder: a page inside it may
        // share the folder's path (its overview), and must not make the
        // folder its own parent.
        if (!item.path || map.has(item.path)) continue;
        map.set(item.path, parent);
        if (item.children?.length) walk(item.children, item.path);
      }
    };
    walk(props.items, null);
    return map;
  });

  watch(
    [path, () => props.items],
    () => {
      const holding: [string, boolean][] = [];
      const walk = (items: ContentNavigationItem[]) => {
        for (const item of items) {
          if (!item.path || !item.children?.length || !contains(item)) continue;
          holding.push([item.path, true]);
          walk(item.children);
        }
      };
      walk(props.items);
      open.value = Object.fromEntries(holding);
    },
    { immediate: true }
  );

  return {
    open,
    parent: (folder) => parents.value.get(folder),
    nested: () => props.nested
  };
}

/**
 * A folder on the sidebar's top level is a group, drawn as one and folding on
 * its own. Every other folder is an entry of its parent (#239).
 */
function isGroup(item: ContentNavigationItem) {
  return tree.parent(item.path ?? '') === null && !tree.nested();
}

function isOpen(item: ContentNavigationItem) {
  return tree.open.value[item.path ?? ''] ?? false;
}

/**
 * Opening a folder folds its open sibling — one open folder per level, so the
 * tree does not keep growing as the reader explores (#239). The groups at the
 * top follow the same rule, like the section groups do.
 */
function setOpen(item: ContentNavigationItem, value: boolean) {
  const folder = item.path ?? '';
  const next = { ...tree.open.value, [folder]: value };
  if (value) {
    const parent = tree.parent(folder);
    for (const other of Object.keys(next)) {
      if (other !== folder && tree.parent(other) === parent)
        next[other] = false;
    }
  }
  tree.open.value = next;
}
</script>

<template>
  <component
    :is="label ? 'nav' : 'div'"
    class="text-[13px]"
    :aria-label="label || undefined"
  >
    <!-- A NESTED LEVEL IS A LINE (#239), the way the contents list draws one:
         the list carries a muted rule along all its children, each entry
         lies on it with a segment of its own, and the current page lights
         its segment in `primary`. That line is what tells a child from a
         heading. A tree under a group heading draws it from the top. -->
    <ul class="space-y-0.5" :class="{ 'ms-3.5 border-s': props.nested }">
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
            <Since
              v-if="typeof item.since === 'string'"
              :version="item.since"
              :inline="false"
              class="ms-auto"
            />
          </p>
          <ul class="mt-0.5 ms-3.5 space-y-0.5 border-s">
            <li v-for="child in item.children" :key="child.path">
              <DuxtNavigationLink :item="child" :depth="props.depth" />
            </li>
          </ul>
        </template>

        <UiCollapsible
          v-else-if="item.children?.length"
          :open="isOpen(item)"
          @update:open="(value) => setOpen(item, value)"
        >
          <!-- A group reads as a heading; a folder below it as an entry of
               its parent, on the parent's line, set apart from the heading by
               weight and colour as well (#239). -->
          <UiCollapsibleTrigger
            class="group flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 transition-colors"
            :style="isGroup(item) ? undefined : indent(props.depth)"
            :class="
              isGroup(item)
                ? 'rounded-md font-medium text-foreground hover:bg-accent'
                : [
                    '-ms-px border-s border-transparent hover:text-foreground',
                    { 'hover:border-primary/60': props.depth === 1 },
                    contains(item) ? 'text-foreground' : 'text-muted-foreground'
                  ]
            "
          >
            <Icon
              v-if="iconOf(item)"
              :name="iconOf(item)!"
              class="size-4 shrink-0"
              :class="{ 'text-muted-foreground': isGroup(item) }"
            />
            <!-- `me-auto` rather than the chevron's `ms-auto`, so a `since`
                 badge sits beside the chevron whether or not it shows. -->
            <span data-duxt-navigation-title class="me-auto truncate">{{
              item.title
            }}</span>
            <Since
              v-if="typeof item.since === 'string'"
              :version="item.since"
              :inline="false"
            />
            <Icon
              name="lucide:chevron-right"
              class="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90"
            />
          </UiCollapsibleTrigger>

          <!-- Opens and closes by height (#239), tw-animate-css's keyframes on
               the height reka-ui measures; a reader who asked for less motion
               gets the global near-zero duration (`duxt.css`). The clip the
               animation needs is widened by a margin the padding takes back,
               so it does not cut the focus ring of the entries at its edges. -->
          <UiCollapsibleContent
            class="-m-1 overflow-hidden p-1 data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down"
          >
            <!-- A group starts the line; a folder below it stays on it. -->
            <ul
              class="mt-0.5 space-y-0.5"
              :class="{ 'ms-3.5 border-s': isGroup(item) }"
            >
              <li v-for="child in item.children" :key="child.path">
                <!-- A group's entries start the line; a folder's step in. -->
                <DuxtNavigationLink
                  :item="child"
                  :depth="isGroup(item) ? props.depth : props.depth + 1"
                />
              </li>
            </ul>
          </UiCollapsibleContent>
        </UiCollapsible>

        <DuxtNavigationLink v-else :item="item" :depth="props.depth" />
      </li>
    </ul>
  </component>
</template>
