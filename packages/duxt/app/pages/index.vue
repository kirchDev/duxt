<script setup lang="ts">
import {
  otherChineseScript,
  type DuxtFallbackLocale
} from '@duxt/utils/locale-script';
import type { PageCollectionItemBase } from '@nuxt/content';
import { sourcesForRoute } from '../../build/sources/sources-resolve';

definePageMeta({ duxtMarkdownLanding: true });

const route = useRoute();
const duxt = useDuxtConfig();
const { locale, fallbackLocale } = useI18n();
const page = shallowRef<PageCollectionItemBase | null>(null);
/** Where the page came from, and who asked: `locale` moves on before it does. */
const origin = shallowRef<{ from?: string; asked?: string }>({});

// A consumer can still import this page for its configured landing and slots.
if (route.meta.duxtMarkdownLanding === true) {
  const { data, error } = await useAsyncData(
    () => `duxt-landing-${locale.value}`,
    async () => {
      const sources = (duxt.resolvedSources ?? []).filter(
        (source) => !source.prefix && !source.generated
      );
      const chain = sourcesForRoute(
        '/',
        locale.value,
        sources,
        fallbackLocale.value as DuxtFallbackLocale | undefined
      );

      // Read before the first await, like the chain it belongs to.
      const asked = locale.value;

      for (const { collection, locale: from } of chain) {
        const roots = await queryCollection(collection as DuxtCollectionArg)
          .path('/')
          .all();
        const landing = roots.find(
          (root: PageCollectionItemBase & { layout?: string }) =>
            root.extension === 'md' &&
            (duxt.deployment === 'landing' ||
              (root.layout ?? root.meta?.layout) === 'landing')
        );
        if (landing) return { page: landing, from, asked };
      }
      return { page: null };
    }
  );
  if (error.value) {
    if (import.meta.client) error.value.fatal = true;
    throw error.value;
  }
  watchEffect(() => {
    page.value = data.value?.page ?? null;
    origin.value = { from: data.value?.from, asked: data.value?.asked };
    if (error.value) showError(error.value);
  });
}

/** An original in the other Chinese script is served with its notice, as any page is. */
const otherScript = computed(() => {
  const { from, asked } = origin.value;
  return !!page.value && !!from && !!asked && otherChineseScript(from, asked);
});
provide(
  DUXT_CONTENT_LOCALE,
  computed(() => (page.value ? origin.value.from : undefined))
);

useDuxtLandingSeo(page);
useSeoMeta({
  robots: () => (otherScript.value ? 'noindex, follow' : undefined)
});
</script>

<template>
  <DuxtLandingShell v-if="page" :wide="duxt.landing?.wide" pad-bottom>
    <div
      v-if="otherScript"
      class="mx-auto -mb-(--duxt-landing-gap) w-full max-w-5xl px-4 pt-8"
    >
      <DuxtTranslationBanner :from="origin.from" />
    </div>
    <ContentRenderer :value="page" class="contents" />
  </DuxtLandingShell>
  <DuxtConfiguredLanding v-else>
    <template v-if="$slots.features" #features="features">
      <slot name="features" v-bind="features" />
    </template>
    <template v-if="$slots.operation" #operation="operation">
      <slot name="operation" v-bind="operation" />
    </template>
  </DuxtConfiguredLanding>
</template>
