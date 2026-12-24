<script setup lang="ts">
// Which section the reader is in, and the others to switch to, at the top of
// the sidebar head. The label wraps rather than truncating: a section name is
// how the reader knows where they are, and cutting it to a third hides
// exactly that.
const props = defineProps<{
  sections: readonly DuxtReadonlySection[];
  current?: DuxtReadonlySection;
}>();

const localeLink = useDuxtLink();

const sectionKey = (section: DuxtReadonlySection) =>
  section.to ?? asText(section.label) ?? '';

const isCurrent = (section: DuxtReadonlySection) =>
  Boolean(props.current && sectionKey(props.current) === sectionKey(section));
</script>

<template>
  <UiDropdownMenu>
    <UiDropdownMenuTrigger as-child>
      <button
        type="button"
        data-duxt-section-picker
        class="flex w-full cursor-pointer items-center gap-2 rounded-md border p-2 text-start text-sm transition-colors hover:bg-accent"
        :aria-label="`${$t('duxt.nav.sections')}: ${props.current?.label ?? ''}`"
      >
        <Icon
          v-if="props.current?.icon"
          :name="props.current.icon"
          class="size-4 shrink-0 text-muted-foreground"
        />
        <span
          class="min-w-0 font-medium [overflow-wrap:anywhere]"
          data-duxt-section-picker-label
          ><DuxtBidi :text="props.current?.label"
        /></span>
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
        v-for="section in props.sections"
        :key="sectionKey(section)"
        as-child
      >
        <NuxtLink
          :to="localeLink(section.to)"
          :aria-current="isCurrent(section) ? 'true' : undefined"
        >
          <Icon
            v-if="section.icon"
            :name="section.icon"
            class="size-4 shrink-0 text-muted-foreground"
          />
          <span class="min-w-0 [overflow-wrap:anywhere]"
            ><DuxtBidi :text="section.label"
          /></span>
          <Icon
            name="lucide:check"
            class="ms-auto size-3.5 shrink-0"
            :class="isCurrent(section) ? '' : 'opacity-0'"
          />
        </NuxtLink>
      </UiDropdownMenuItem>
    </UiDropdownMenuContent>
  </UiDropdownMenu>
</template>
