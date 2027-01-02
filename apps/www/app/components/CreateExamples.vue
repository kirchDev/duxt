<script setup lang="ts">
import entries from '#build/duxt-gallery-entries.mjs';
import { localExamples } from '../create/demo';
import { createMessages } from '../create/messages';

const { locale } = useI18n();
const text = computed(() => createMessages(locale.value));
const { collection, baseCollection } = useDuxtCollection();

// Render the examples the reader would find in the components guide, including
// their source tabs. Return just those blocks in the prerendered payload.
const { data: examples } = await useAsyncData(
  () => `create-examples-${locale.value}`,
  async () => {
    for (const name of new Set([collection.value, baseCollection.value])) {
      const guide = await queryCollection(name as DuxtCollectionArg)
        .path('/writing/components')
        .select('body')
        .first();
      const available = localExamples(guide?.body);
      if (available.length) return available;
    }
    return [];
  }
);

const query = ref('');
const term = computed(() =>
  query.value.trim().toLowerCase().replace(/^::/, '')
);
const filtered = computed(() =>
  (examples.value ?? []).filter(({ tag }) => tag.includes(term.value))
);
const gallery = computed(
  () =>
    entries.length > 0 &&
    [
      'gallery',
      'duxtlandingshowcasegallery',
      'landing-showcase-gallery',
      text.value.gallery.toLowerCase()
    ].some((name) => name.includes(term.value))
);
const count = computed(() => filtered.value.length + Number(gallery.value));
</script>

<template>
  <section
    v-if="examples?.length || entries.length"
    id="mdc"
    data-create-examples
    class="order-last col-span-full grid min-w-0 scroll-mt-4 gap-5 border-t pt-6"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="flex items-center gap-2 text-lg font-semibold tracking-tight">
        {{ text.components }}
        <span role="status" class="text-sm font-normal text-muted-foreground">{{
          count
        }}</span>
      </h2>
      <label class="relative w-full sm:max-w-64">
        <Icon
          name="lucide:search"
          class="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <UiInput
          v-model="query"
          type="search"
          class="bg-card ps-9 font-mono"
          :aria-label="text.components"
          placeholder="::callout"
        />
      </label>
    </div>
    <section v-if="gallery" data-create-gallery class="grid min-w-0 gap-3">
      <h2 class="flex flex-wrap items-center gap-2 text-sm font-medium">
        {{ text.gallery }}
        <code class="text-xs text-muted-foreground"
          >DuxtLandingShowcaseGallery</code
        >
      </h2>
      <DuxtLandingShowcaseGallery :entries="entries" />
    </section>
    <div
      v-if="filtered.length"
      class="grid items-start gap-5 min-[48rem]:grid-cols-2 min-[76rem]:grid-cols-3 min-[108rem]:grid-cols-4"
    >
      <div
        v-for="example of filtered"
        :key="example.index"
        class="grid min-w-0 grid-cols-1 gap-2"
      >
        <h3 class="font-mono text-sm font-medium">::{{ example.tag }}</h3>
        <ContentRenderer
          :value="example.content"
          class="typeset typeset-docs min-w-0 [&>*]:my-0!"
        />
      </div>
    </div>
    <p v-else-if="!gallery" class="text-sm wrap-anywhere">
      {{ $t('duxt.search.empty', { query }) }}
    </p>
  </section>
</template>
