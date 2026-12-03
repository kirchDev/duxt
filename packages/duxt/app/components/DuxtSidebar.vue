<script setup lang="ts">
// The sidebar: a head with the controls that decide which tree the reader is
// in — the section, search, the version — and the tree under it. The head
// stays put while the tree scrolls, so the controls are never scrolled away
// from the tree they change.
const props = defineProps<{ label?: string }>();

const duxt = useDuxtConfig();
const path = useDuxtPath();
const { data: navigation } = await useDuxtNavigation();
const { items, groups, picker, current, collapsible, controls } =
  useDuxtSidebar(navigation);
// The editions this page is in (#194), above the version: an edition has
// versions of its own.
const { options: editions } = useDuxtEdition();

const sectionKey = (section: DuxtSection) =>
  section.to ?? asText(section.label) ?? '';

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
  [() => current.value && sectionKey(current.value), path],
  ([key]) => {
    if (key) open.value = { [key]: true };
  },
  { immediate: true }
);
</script>

<template>
  <!-- One landmark for the whole column, head included: the version and the
       picker are navigation too, and content outside every landmark is lost
       to a screen reader's landmark list. -->
  <nav
    data-duxt-sidebar
    class="flex max-h-full min-h-0 flex-col"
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

        <DuxtVersion v-if="duxt.version" variant="block" />
      </template>
    </div>

    <div
      class="min-h-0 flex-1 overflow-y-auto pe-2"
      :class="{
        'border-t pt-4': picker.length || controls || editions.length > 1
      }"
    >
      <div v-if="groups.length" class="text-[13px]">
        <ul class="space-y-3">
          <li
            v-for="group in groups"
            :key="sectionKey(group.section)"
            :data-duxt-sidebar-group="sectionKey(group.section)"
          >
            <UiCollapsible
              v-if="collapsible"
              :open="open[sectionKey(group.section)] ?? false"
              @update:open="
                (value) => (open[sectionKey(group.section)] = value)
              "
            >
              <UiCollapsibleTrigger
                class="group flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 font-semibold text-foreground transition-colors hover:bg-accent"
              >
                <Icon
                  v-if="group.section.icon"
                  :name="group.section.icon"
                  class="size-4 text-muted-foreground"
                />
                <span class="truncate">{{ group.section.label }}</span>
                <Icon
                  name="lucide:chevron-right"
                  class="ms-auto size-3.5 text-muted-foreground transition-transform group-data-[state=open]:rotate-90 rtl:rotate-180 rtl:group-data-[state=open]:rotate-90"
                />
              </UiCollapsibleTrigger>

              <UiCollapsibleContent class="mt-0.5">
                <DuxtNavigation :items="group.items" />
              </UiCollapsibleContent>
            </UiCollapsible>

            <template v-else>
              <p
                class="flex items-center gap-2 px-2 py-1.5 font-semibold text-foreground"
              >
                <Icon
                  v-if="group.section.icon"
                  :name="group.section.icon"
                  class="size-4 text-muted-foreground"
                />
                <span class="truncate">{{ group.section.label }}</span>
              </p>
              <DuxtNavigation class="mt-0.5" :items="group.items" />
            </template>
          </li>
        </ul>
      </div>

      <DuxtNavigation v-else :items="items" :collapsible />
    </div>
  </nav>
</template>
