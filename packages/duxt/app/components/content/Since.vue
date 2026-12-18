<script setup lang="ts">
/**
 * `:since{version="v2.1"}` beside a heading.
 *
 * Hangs off the version model rather than repeating it: what the badge says is
 * the version a thing ARRIVED in, which is a fact about the API and not about
 * the page it is documented on — so it stays correct in every version of the
 * docs that carries the sentence.
 *
 * And it shows only where that is news: within the line being read, or ahead
 * of it. A version the line already started with draws nothing
 * (`app/utils/since.ts`; `since.hideOlder: false` keeps every badge). The
 * page title uses the same badge with the page's `since`.
 *
 * For anything else, `:badge[…]` calls the theme's own Badge directly; MDC
 * resolves any globally registered component by name, so a badge with arbitrary
 * text needs no component of its own.
 */
const props = withDefaults(
  defineProps<{
    version?: string;
    /** Beside running text or a heading; off where a flex row spaces it. */
    inline?: boolean;
    /** A muted version label beside the page title. */
    quiet?: boolean;
  }>(),
  { inline: true }
);

const shows = useDuxtSince();
const { t } = useI18n();
/** The badge shows the version alone; what it means is its accessible name. */
const label = computed(() => t('duxt.page.since', { version: props.version }));
</script>

<template>
  <UiBadge
    v-if="shows(props.version)"
    as="span"
    :variant="props.quiet ? 'secondary' : 'default'"
    data-duxt-since
    role="img"
    :aria-label="label"
    :title="label"
    class="rounded-md font-sans leading-tight tracking-normal tabular-nums overflow-visible"
    :class="[
      props.quiet
        ? 'bg-transparent p-0 text-xs font-medium text-muted-foreground'
        : 'gap-0.75 px-1.5 text-sm font-semibold',
      props.inline ? 'ms-2 align-middle' : 'shrink-0'
    ]"
  >
    <Icon
      v-if="!props.quiet"
      name="lucide:rocket"
      class="size-3.5 shrink-0"
      aria-hidden="true"
    />
    {{ props.version }}
  </UiBadge>
</template>
