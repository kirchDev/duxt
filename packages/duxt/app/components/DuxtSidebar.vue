<script setup lang="ts">
// The sidebar: a head with the controls that decide which tree the reader is
// in — the section, search, the version — and the tree under it. The head
// stays put while the tree scrolls, so the controls are never scrolled away
// from the tree they change.
const props = defineProps<{ label?: string }>();

const duxt = useDuxtConfig();
const localeLink = useDuxtLink();
const { data: navigation } = await useDuxtNavigation();
const { items, groups, picker, current, collapsible } =
  useDuxtSidebar(navigation);

const sectionKey = (section: DuxtSection) =>
  section.to ?? asText(section.label) ?? '';

/**
 * Only the group the page is in is open, and it opens on every arrival — by
 * search, a deep link or the back button — because that is a change of page,
 * and the reader came for that page's group. Between arrivals the reader folds
 * what they like.
 */
const open = ref<Record<string, boolean>>({});
watch(
  () => current.value && sectionKey(current.value),
  (key) => {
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
    <div data-duxt-sidebar-head class="flex shrink-0 flex-col gap-2 pe-2 pb-4">
      <UiDropdownMenu v-if="picker.length">
        <UiDropdownMenuTrigger as-child>
          <button
            type="button"
            data-duxt-section-picker
            class="flex w-full cursor-pointer items-center gap-2 rounded-md border p-2 text-start text-sm transition-colors hover:bg-accent"
            :aria-label="`${$t('duxt.nav.sections')}: ${current?.label ?? ''}`"
          >
            <Icon
              v-if="current?.icon"
              :name="current.icon"
              class="size-4 shrink-0 text-muted-foreground"
            />
            <span class="truncate font-medium">{{ current?.label }}</span>
            <Icon
              name="lucide:chevrons-up-down"
              class="ms-auto size-3.5 shrink-0 text-muted-foreground"
            />
          </button>
        </UiDropdownMenuTrigger>

        <UiDropdownMenuContent
          align="start"
          :portal="false"
          class="w-[var(--reka-dropdown-menu-trigger-width)]"
        >
          <UiDropdownMenuItem
            v-for="section in picker"
            :key="sectionKey(section)"
            as-child
          >
            <NuxtLink
              :to="localeLink(section.to)"
              :aria-current="
                current && sectionKey(current) === sectionKey(section)
                  ? 'true'
                  : undefined
              "
            >
              <Icon
                v-if="section.icon"
                :name="section.icon"
                class="size-4 text-muted-foreground"
              />
              <span class="truncate">{{ section.label }}</span>
              <Icon
                name="lucide:check"
                class="ms-auto size-3.5"
                :class="
                  current && sectionKey(current) === sectionKey(section)
                    ? ''
                    : 'opacity-0'
                "
              />
            </NuxtLink>
          </UiDropdownMenuItem>
        </UiDropdownMenuContent>
      </UiDropdownMenu>

      <DuxtSearch />

      <DuxtVersion v-if="duxt.version" variant="block" />
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto border-t pt-4 pe-2">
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

      <DuxtNavigation v-else :items="items" />
    </div>
  </nav>
</template>
