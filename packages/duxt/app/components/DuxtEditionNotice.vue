<script setup lang="ts">
// Said on the page a reader lands on when the edition they switched to has
// no counterpart of the page they left (#194): which page is missing here,
// and the way back to it. Never a 404 instead.
//
// Read from the link's hash (`DUXT_EDITION_FROM`), which the server never
// sees — so it renders after mounting, or hydration would disagree with the
// prerendered HTML.
const route = useRoute();
const localeLink = useDuxtLink();
const { current, pageAt, labelOf } = useDuxtEdition();

const mounted = ref(false);
onMounted(() => (mounted.value = true));

const from = computed(() => {
  if (!mounted.value) return undefined;
  const hash = route.hash.slice(1);
  if (!hash.startsWith(DUXT_EDITION_FROM)) return undefined;
  try {
    return decodeURIComponent(hash.slice(DUXT_EDITION_FROM.length));
  } catch {
    return undefined;
  }
});

const missing = computed(() => {
  const path = from.value;
  const page = path ? pageAt(path) : undefined;
  if (!path || !page || !current.value || page.edition === current.value)
    return undefined;
  return {
    to: localeLink(path) ?? path,
    title: page.title ?? path,
    from: labelOf(page.edition),
    here: labelOf(current.value)
  };
});
</script>

<template>
  <UiAlert
    v-if="missing"
    role="status"
    data-duxt-edition-notice
    class="mb-6 flex items-start gap-2.5 rounded-md border border-s-2 border-s-primary bg-muted/30 px-3 py-2.5"
  >
    <Icon name="lucide:file-x" class="mt-[3px] size-4 shrink-0 text-primary" />

    <UiAlertDescription class="min-w-0 flex-1 text-muted-foreground">
      {{
        $t('duxt.edition.missing', {
          page: missing.title,
          edition: missing.here
        })
      }}

      <NuxtLink
        :to="missing.to"
        class="font-medium text-foreground underline underline-offset-4"
      >
        {{
          $t('duxt.edition.back', {
            page: missing.title,
            edition: missing.from
          })
        }}
      </NuxtLink>
    </UiAlertDescription>
  </UiAlert>
</template>
