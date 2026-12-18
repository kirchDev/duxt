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
 * sidebar and the page title draw the same badge from a page's or a folder's
 * `since`.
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
    data-duxt-since
    role="img"
    :aria-label="label"
    :title="label"
    class="rounded-md font-sans text-[length:clamp(0.8125rem,0.65em,1.125rem)] leading-tight font-semibold tracking-normal tabular-nums"
    :class="props.inline ? 'ms-2 align-middle' : 'shrink-0'"
  >
    {{ props.version }}
  </UiBadge>
</template>
