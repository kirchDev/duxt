<script setup lang="ts">
import type { ContentNavigationItem } from '@nuxt/content';
// The tree under the sidebar head, and the same tree in the mobile sheet's
// scope level (#197): one rendering, so the two never disagree about which
// group is open or how a section is drawn. Data in, not looked up, so the
// sheet can mount it on open without an async setup.
const props = defineProps<{
  items: ContentNavigationItem[];
  groups: { section: DuxtReadonlySection; items: ContentNavigationItem[] }[];
  current?: DuxtReadonlySection;
  collapsible: boolean;
}>();

const path = useDuxtPath();
const localeLink = useDuxtLink();

const sectionKey = (section: DuxtReadonlySection) =>
  section.to ?? asText(section.label) ?? '';

const isCurrent = (section: DuxtReadonlySection) =>
  Boolean(props.current && sectionKey(props.current) === sectionKey(section));

/**
 * Only the group the page is in is open, and it opens on every arrival — by
 * search, a deep link or the back button — because that is a change of page,
 * and the reader came for that page's group. Between arrivals the reader folds
 * what they like.
 */
const open = ref<Record<string, boolean>>({});
// The path as well as the section: a link to another page of a group the
// reader had folded is an arrival in that group too.
watch(
  [() => props.current && sectionKey(props.current), path],
  ([key]) => {
    if (key) open.value = { [key]: true };
  },
  { immediate: true }
);

/**
 * Opening a section folds every other one: the sections are an accordion too,
 * so the sidebar never stacks two open areas on top of each other.
 */
function setOpen(key: string, value: boolean) {
  open.value = value ? { [key]: true } : { ...open.value, [key]: false };
}
</script>

<template>
  <div v-if="props.groups.length" class="text-[13px]">
    <ul class="space-y-1">
      <li
        v-for="group in props.groups"
        :key="sectionKey(group.section)"
        :data-duxt-sidebar-group="sectionKey(group.section)"
      >
        <!-- An area with no node in this tree — a generated reference, a
             second source under the same prefix — is a link of its own: there
             is nothing to fold, and the heading is where it leads (#219). -->
        <NuxtLink
          v-if="!group.items.length"
          :to="localeLink(group.section.to)"
          :aria-current="
            path === group.section.to
              ? 'page'
              : isCurrent(group.section)
                ? 'true'
                : undefined
          "
          data-duxt-sidebar-group-link
          class="flex items-center gap-2 rounded-md border-s px-3 py-(--duxt-nav-padding) font-semibold transition-colors"
          :class="
            isCurrent(group.section)
              ? 'duxt-active-item border-primary'
              : 'border-transparent text-foreground hover:bg-accent'
          "
        >
          <Icon
            v-if="group.section.icon"
            :name="group.section.icon"
            class="size-4"
            :class="!isCurrent(group.section) && 'text-muted-foreground'"
          />
          <span class="truncate"><DuxtBidi :text="group.section.label" /></span>
        </NuxtLink>

        <UiCollapsible
          v-else-if="props.collapsible"
          :open="open[sectionKey(group.section)] ?? false"
          @update:open="(value) => setOpen(sectionKey(group.section), value)"
        >
          <UiCollapsibleTrigger
            class="group flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-(--duxt-nav-padding) font-semibold text-foreground transition-colors hover:bg-accent"
          >
            <Icon
              v-if="group.section.icon"
              :name="group.section.icon"
              class="size-4 text-muted-foreground"
            />
            <span class="truncate"
              ><DuxtBidi :text="group.section.label"
            /></span>
            <Icon
              name="lucide:chevron-right"
              class="ms-auto size-3.5 text-muted-foreground transition-transform group-data-[state=open]:rotate-90 rtl:rotate-180 rtl:group-data-[state=open]:rotate-90"
            />
          </UiCollapsibleTrigger>

          <!-- Animated like every folder below it (#239); see
               `DuxtNavigation` for the clip and its margin. -->
          <UiCollapsibleContent
            class="-m-1 overflow-hidden p-1 data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down"
          >
            <DuxtNavigation class="mt-0.5" :items="group.items" nested />
          </UiCollapsibleContent>
        </UiCollapsible>

        <template v-else>
          <p
            class="flex items-center gap-2 px-3 py-(--duxt-nav-padding) font-semibold text-foreground"
          >
            <Icon
              v-if="group.section.icon"
              :name="group.section.icon"
              class="size-4 text-muted-foreground"
            />
            <span class="truncate"
              ><DuxtBidi :text="group.section.label"
            /></span>
          </p>
          <DuxtNavigation class="mt-0.5" :items="group.items" nested />
        </template>
      </li>
    </ul>
  </div>

  <DuxtNavigation
    v-else
    :items="props.items"
    :collapsible="props.collapsible"
  />
</template>
