<script setup lang="ts">
import type { ComputedRef } from 'vue';
import { partialsCollection } from '../../../build/sources/sources-resolve';
import { includableSources } from '@duxt/utils/locale-script';

/**
 * `:partial{name="install"}` — a block written once and rendered in every
 * source that needs it.
 *
 * Content ships no include directive, and across repositories that is a gap
 * with no workaround: an install note that must read the same in three projects
 * is copied into three projects and drifts. The partials collection is built
 * from every source's `_partials/` folder, so a block defined in one repository
 * is available to the pages of another.
 *
 * TRANSLATED like the pages around it, and through the same chain: a partials
 * collection per language, tried best first, falling back to the untranslated
 * original. Without that a German page including `:partial{name="install"}`
 * renders an English block in the middle of German prose — which is worse than
 * an untranslated page, because nothing on the page says it happened.
 *
 * A block has no notice of its own, so it never crosses between the two Chinese
 * scripts, whatever language the page around it fell back to. Only a page that
 * was itself delivered in the other script, with its notice, includes blocks in
 * it.
 *
 * A missing partial renders nothing rather than an error. A page whose install
 * note failed to resolve is still a readable page; the build says so instead —
 * see `modules/validate.ts`.
 */
const props = defineProps<{ name?: string }>();

const { source, fallbacks } = useDuxtCollection();
const { locale } = useI18n();
const delivered = inject<ComputedRef<string | undefined> | null>(
  DUXT_CONTENT_LOCALE,
  null
);

/**
 * The collections to try, best first — the page's own chain, mapped onto the
 * partials collections. The same order, deliberately: a page and the blocks it
 * includes falling back to different languages is how a page ends up half
 * translated.
 */
const chain = computed(() =>
  [
    ...new Set(
      includableSources(
        [source.value, ...fallbacks.value].filter((entry) => entry != null),
        locale.value,
        delivered?.value
      ).map((entry) => partialsCollection(entry))
    )
  ].map((name) => name as DuxtCollectionArg)
);

const { data: partial } = await useAsyncData(
  // Different language fallbacks can resolve the same name to different content.
  () => `duxt-partial-${JSON.stringify([props.name, ...chain.value])}`,
  async () => {
    const name = props.name;
    if (!name) return null;

    for (const collection of chain.value) {
      const found = await queryCollection(collection)
        .where('stem', 'LIKE', `%_partials/${name}`)
        .first();

      if (found) return found;
    }

    return null;
  }
);
</script>

<template>
  <ContentRenderer v-if="partial" :value="partial" />
</template>
