<script setup lang="ts">
import type { DuxtFallbackLocale } from '@duxt/utils/locale-script';
import { isNavigationMeta } from '../../build/content/navigation-meta';
import { sourcesForRoute } from '../../build/sources/sources-resolve';

/**
 * Said on the page a reader lands on when the version they switched to lacks
 * the page they left: which page that is, and the way back to it.
 *
 * The link's hash (`versionSwitchLink`) carries that page's path and nothing
 * else. Its title comes from the content, and a path no other version of this
 * source serves draws nothing, so a crafted link can neither put words on the
 * page nor point the way back anywhere else. The server never sees a hash, so
 * all of it happens after mounting.
 */
const nuxtApp = useNuxtApp();
const route = useRoute();
const path = useDuxtPath();
const localeLink = useDuxtLink();
const { locale, fallbackLocale } = useI18n();
const { sources, choices } = useDuxtVersion();

const mounted = ref(false);
onMounted(() => (mounted.value = true));

const switched = computed(() => {
  const left = mounted.value ? versionSwitchedFrom(route.hash) : undefined;
  if (!left) return undefined;

  const from = versionServing(left, choices.value, sources.value);
  const here = versionServing(path.value, choices.value, sources.value);
  if (!from || !here || from.to === here.to) return undefined;

  return { path: left, from: from.label, here: here.label };
});

/** The title of the page at `at`, or its path where it has none. */
async function titleAt(at: string) {
  // A folder's `.navigation.yml` is a row, not a page.
  if (isNavigationMeta(at)) return undefined;

  const chain = sourcesForRoute(
    at,
    locale.value,
    sources.value,
    fallbackLocale.value as DuxtFallbackLocale | undefined
  );
  for (const { collection } of chain) {
    const page = await queryCollection(collection as DuxtCollectionArg)
      .path(at)
      .select('title')
      .first();
    if (page) return page.title || at;
  }
  return undefined;
}

const title = shallowRef<string>();
watch([switched, locale], async ([now], _before, onCleanup) => {
  let stale = false;
  onCleanup(() => (stale = true));
  title.value = undefined;
  if (!now) return;

  const found = await titleAt(now.path).catch(() => undefined);
  if (!stale) title.value = found;
});

/**
 * Nuxt scrolls to the element a hash names, and this one names none: a reader
 * who switched halfway down a page would stay there, below the notice. Back and
 * a reload keep the position they restore.
 */
const loaded = nuxtApp.isHydrating ? route.fullPath : undefined;
watch(
  () => switched.value?.path,
  (left) => {
    if (!left || route.fullPath === loaded) return;
    if (nuxtApp.$duxtArrival.traversed) return;
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
);
</script>

<template>
  <UiAlert
    v-if="switched && title"
    role="status"
    data-duxt-version-notice
    class="mb-6 flex items-start gap-2.5 rounded-md border border-s-2 border-s-primary bg-muted/30 px-3 py-2.5"
  >
    <Icon name="lucide:file-x" class="mt-[3px] size-4 shrink-0 text-primary" />

    <UiAlertDescription
      class="min-w-0 flex-1 wrap-anywhere text-muted-foreground"
    >
      {{ $t('duxt.version.missing', { page: title, version: switched.here }) }}

      <NuxtLink
        :to="localeLink(switched.path)"
        class="font-medium text-foreground underline underline-offset-4"
      >
        {{ $t('duxt.version.back', { page: title, version: switched.from }) }}
      </NuxtLink>
    </UiAlertDescription>
  </UiAlert>
</template>
