<script setup lang="ts">
// The edition switcher (#194): a segmented row of links up to three
// editions, a menu of links from four on. Every option is a real link — the
// counterpart page, or the closest page with a fallback explanation — so the
// prerender reaches every target, and the URL stays the truth: nothing is
// remembered, nothing redirects on a remembered choice.
const { options, label } = useDuxtEdition();
const { localeProperties, t } = useI18n();

const id = useId();
const name = computed(() => label.value ?? t('duxt.edition.label'));
const current = computed(() => options.value.find((option) => option.current));
const fallbackSummary = computed(() => {
  const labels = options.value
    .filter((option) => !option.exact)
    .map((option) => option.label);
  if (!labels.length) return;
  const editions = new Intl.ListFormat(
    localeProperties.value.language ?? 'en'
  ).format(labels);
  return t('duxt.edition.fallbackSummary', { editions });
});

// The menu's links exist only while it is open, so the prerender is told
// about every target itself — the way `DuxtHeader` names version pages.
if (import.meta.prerender && options.value.length > 3)
  prerenderRoutes(
    options.value.map((option) => option.to.split('#')[0]!).filter(Boolean)
  );
</script>

<template>
  <nav v-if="options.length > 1" data-duxt-edition-switch :aria-label="name">
    <template v-if="options.length <= 3">
      <ul class="flex gap-0.5 rounded-md border bg-muted/40 p-0.5 text-sm">
        <li
          v-for="(option, index) in options"
          :key="option.source"
          class="min-w-0 flex-1"
        >
          <NuxtLink
            :to="option.to"
            :aria-current="option.current ? 'page' : undefined"
            :aria-describedby="
              option.exact ? undefined : `${id}-fallback-${index}`
            "
            :title="option.exact ? undefined : $t('duxt.edition.fallback')"
            class="flex h-full items-center justify-center gap-1.5 rounded px-2 py-1 text-center transition-colors"
            :class="
              option.current
                ? 'bg-background font-medium text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            "
          >
            <Icon
              v-if="option.icon"
              :name="option.icon"
              class="size-4 shrink-0"
            />
            <span class="min-w-0 [overflow-wrap:anywhere]">{{
              option.label
            }}</span>
            <span v-if="!option.exact" :id="`${id}-fallback-${index}`" hidden>{{
              $t('duxt.edition.fallback')
            }}</span>
          </NuxtLink>
        </li>
      </ul>
      <p
        v-if="fallbackSummary"
        aria-hidden="true"
        class="mt-1 px-2 text-xs text-muted-foreground [overflow-wrap:anywhere]"
      >
        {{ fallbackSummary }}
      </p>
    </template>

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
