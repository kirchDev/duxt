<script setup lang="ts">
import type { DuxtFallbackLocale } from '@duxt/utils/locale-script';
import type { PageCollectionItemBase } from '@nuxt/content';
import { sourcesForRoute } from '../../build/sources/sources-resolve';

definePageMeta({ duxtMarkdownLanding: true });

const route = useRoute();
const duxt = useDuxtConfig();
const { locale, fallbackLocale } = useI18n();
const page = shallowRef<PageCollectionItemBase | null>(null);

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

      for (const { collection } of chain) {
        const roots = await queryCollection(collection as DuxtCollectionArg)
          .path('/')
          .all();
        const landing = roots.find(
          (root: PageCollectionItemBase & { layout?: string }) =>
            root.extension === 'md' &&
            (duxt.deployment === 'landing' ||
              (root.layout ?? root.meta?.layout) === 'landing')
        );
        if (landing) return { page: landing };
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
    if (error.value) showError(error.value);
  });
}

useDuxtLandingSeo(page);
</script>

<template>
  <DuxtLandingShell v-if="page" :wide="duxt.landing?.wide" pad-bottom>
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
