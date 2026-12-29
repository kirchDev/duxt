<script setup lang="ts">
/**
 * The language switcher, built like DuxtVersion beside it: nothing at all when
 * there is only one choice, a dropdown when there are several. A single-locale
 * consumer therefore never sees how many languages duxt speaks.
 *
 * `switchLocalePath` rather than a link to the locale's root — switching
 * language on a page about deploying should land on that same page in the new
 * language, not throw the reader back to the front door.
 *
 * With `no_prefix` that is the address already open, for every language, and a
 * link to it does nothing. There an entry is an action that switches in place.
 */
const { locale, locales, strategy, differentDomains, setLocale } = useI18n();
const switchLocalePath = useSwitchLocalePath();
const nuxtLink = resolveComponent('NuxtLink');
const inPlace = strategy === 'no_prefix' && !differentDomains;

const available = computed(() =>
  locales.value.map((entry) => ({
    code: entry.code,
    // Falls back to the code so a consumer's own locale still reads as
    // something rather than rendering blank when it declares no `name`.
    label: entry.name ?? entry.code,
    flag: flagFor(entry.code)
  }))
);

const current = computed(() =>
  available.value.find((entry) => entry.code === locale.value)
);

/**
 * `flag:xx-4x3`, from the region half of the code — the same derivation the
 * icon client bundle in nuxt.config.ts uses, so every flag this renders is one
 * that was inlined at build time.
 *
 * Null for a locale that names no region (`ja`, `he`): there is no country to
 * show, and a flag guessed from a language is wrong more often than it is
 * right. The dropdown then simply shows the name.
 */
function flagFor(code: string): string | null {
  const region = code.split('-')[1];
  return region && /^[a-z]{2}$/i.test(region)
    ? `flag:${region.toLowerCase()}-4x3`
    : null;
}
</script>

<template>
  <UiDropdownMenu v-if="available.length > 1">
    <!-- `title`, NOT a tooltip. The tooltip version swapped the button for a
         second element whenever the menu closed (to keep the tooltip from
         reopening on the returned focus), and reka's dropdown keeps the
         element it was first anchored to: the NEXT open positioned itself
         against a node no longer in the document and landed in the top-left
         corner. Gildstone hit the same drift with tooltips on its collapsed
         sidebar dropdowns and fixed it the same way (9122050). A trigger has
         to stay one element for the life of the menu. -->
    <UiDropdownMenuTrigger as-child>
      <UiButton
        variant="ghost"
        size="icon"
        :aria-label="$t('duxt.locale.switch')"
        :title="$t('duxt.locale.switch')"
      >
        <Icon
          v-if="current?.flag"
          :name="current.flag"
          class="size-4 rounded-[2px]"
        />
        <Icon v-else name="lucide:languages" class="size-4" />
      </UiButton>
    </UiDropdownMenuTrigger>

    <UiDropdownMenuContent
      align="end"
      class="max-h-[min(20rem,var(--reka-dropdown-menu-content-available-height))] w-48"
    >
      <UiDropdownMenuItem
        v-for="entry in available"
        :key="entry.code"
        as-child
        @select="inPlace && setLocale(entry.code)"
      >
        <component
          :is="inPlace ? 'div' : nuxtLink"
          v-bind="
            inPlace
              ? { 'aria-current': entry.code === locale ? 'true' : undefined }
              : { to: switchLocalePath(entry.code) }
          "
          class="flex items-center gap-2"
        >
          <Icon
            v-if="entry.flag"
            :name="entry.flag"
            class="size-4 shrink-0 rounded-[2px]"
          />
          <span class="truncate text-sm">{{ entry.label }}</span>
          <Icon
            name="lucide:check"
            class="ms-auto size-3.5 shrink-0"
            :class="entry.code === locale ? '' : 'opacity-0'"
          />
        </component>
      </UiDropdownMenuItem>
    </UiDropdownMenuContent>
  </UiDropdownMenu>
</template>
