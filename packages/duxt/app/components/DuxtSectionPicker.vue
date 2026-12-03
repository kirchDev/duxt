<script setup lang="ts">
// Which section the reader is in, and the others to switch to. In the sidebar
// head, or in the header where a single-page section has no sidebar to hold
// it. The label wraps rather than truncating: a section name is how the reader
// knows where they are, and cutting it to a third hides exactly that.
const props = defineProps<{
  sections: DuxtSection[];
  current?: DuxtSection;
  /** `header`: one line beside the brand, as wide as its label. */
  variant?: 'block' | 'header';
}>();

const localeLink = useDuxtLink();

const sectionKey = (section: DuxtSection) =>
  section.to ?? asText(section.label) ?? '';

const isCurrent = (section: DuxtSection) =>
  Boolean(props.current && sectionKey(props.current) === sectionKey(section));
</script>

<template>
  <UiDropdownMenu>
    <UiDropdownMenuTrigger as-child>
      <button
        type="button"
        data-duxt-section-picker
        class="flex cursor-pointer items-center gap-2 rounded-md border text-start text-sm transition-colors hover:bg-accent"
        :class="
          props.variant === 'header'
            ? 'h-8 shrink-0 px-2 whitespace-nowrap'
            : 'w-full p-2'
        "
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
          >{{ props.current?.label }}</span
        >
        <Icon
          name="lucide:chevrons-up-down"
          class="ms-auto size-3.5 shrink-0 text-muted-foreground"
        />
      </button>
    </UiDropdownMenuTrigger>

    <UiDropdownMenuContent
      align="start"
      :portal="props.variant === 'header'"
      class="min-w-[var(--reka-dropdown-menu-trigger-width)]"
      :class="
        props.variant === 'header'
          ? 'max-w-80'
          : 'w-[var(--reka-dropdown-menu-trigger-width)]'
      "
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
          <span class="min-w-0 [overflow-wrap:anywhere]">{{
            section.label
          }}</span>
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
