<script setup lang="ts">
// The edition switcher (#194): a segmented row of links up to three
// editions, a menu of links from four on. Every option is a real link — the
// counterpart page, or the closest page with a fallback mark — so the
// prerender reaches every target, and the URL stays the truth: nothing is
// remembered, nothing redirects on a remembered choice.
const { options, label } = useDuxtEdition();
const { t } = useI18n();

const name = computed(() => label.value ?? t('duxt.edition.label'));
const current = computed(() => options.value.find((option) => option.current));
const hasFallback = computed(() =>
  options.value.some((option) => !option.exact)
);

// The menu's links exist only while it is open, so the prerender is told
// about every target itself — the way `DuxtHeader` names version pages.
if (import.meta.prerender && options.value.length > 3)
  prerenderRoutes(
    options.value.map((option) => option.to.split('#')[0]!).filter(Boolean)
  );
</script>

<template>
  <nav v-if="options.length > 1" data-duxt-edition-switch :aria-label="name">
    <ul
      v-if="options.length <= 3"
      class="flex gap-0.5 rounded-md border bg-muted/40 p-0.5 text-sm"
    >
      <li v-for="option in options" :key="option.source" class="min-w-0 flex-1">
        <NuxtLink
          :to="option.to"
          :aria-current="option.current ? 'page' : undefined"
          :title="option.exact ? undefined : $t('duxt.edition.fallback')"
          class="relative flex items-center justify-center gap-1.5 rounded px-2 pt-1 text-center transition-colors"
          :class="[
            hasFallback ? 'pb-3' : 'pb-1',
            option.current
              ? 'bg-background font-medium text-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          ]"
        >
          <Icon
            v-if="option.icon"
            :name="option.icon"
            class="size-4 shrink-0"
          />
          <span class="min-w-0 [overflow-wrap:anywhere]">{{
            option.label
          }}</span>
          <template v-if="!option.exact">
            <Icon
              name="lucide:corner-down-right"
              aria-hidden="true"
              class="absolute end-0.5 bottom-0.5 size-2.5"
            />
            <span class="sr-only">({{ $t('duxt.edition.fallback') }})</span>
          </template>
        </NuxtLink>
      </li>
    </ul>

    <UiDropdownMenu v-else>
      <UiDropdownMenuTrigger as-child>
        <button
          type="button"
          class="flex w-full cursor-pointer items-center gap-2 rounded-md border p-2 text-start text-sm transition-colors hover:bg-accent"
        >
          <Icon
            v-if="current?.icon"
            :name="current.icon"
            class="size-4 shrink-0"
          />
          <span class="min-w-0 font-medium [overflow-wrap:anywhere]">{{
            current?.label
          }}</span>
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
          v-for="option in options"
          :key="option.source"
          as-child
        >
          <NuxtLink
            :to="option.to"
            :aria-current="option.current ? 'page' : undefined"
          >
            <Icon
              v-if="option.icon"
              :name="option.icon"
              class="size-4 shrink-0"
            />
            <span class="min-w-0 [overflow-wrap:anywhere]">{{
              option.label
            }}</span>
            <span
              v-if="!option.exact"
              class="ms-auto text-xs text-muted-foreground"
              >{{ $t('duxt.edition.fallback') }}</span
            >
          </NuxtLink>
        </UiDropdownMenuItem>
      </UiDropdownMenuContent>
    </UiDropdownMenu>
  </nav>
</template>
