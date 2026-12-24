<script setup lang="ts">
import type { ContentNavigationItem } from '@nuxt/content';
import { findByPath, navigationCardItems } from '../../utils/navigation-tree';
// `::page-cards` on a section's index page: one card per child, taken from the
// navigation, so a new page appears here without the index being edited.
const props = defineProps<{ path?: string }>();

const path = useDuxtPath();
const localeLink = useDuxtLink();
const interfaceLanguage = useDuxtInterfaceLanguage();
const { source } = useDuxtCollection();

const { data: navigation } = await useDuxtNavigation();

// An authored path is relative to its own source, as a link's is (`ProseA`):
// `/guides` in the Markdown is `/v1/guides` in the tree of that version.
const base = computed(() =>
  props.path
    ? resolveDocumentationPath(props.path, source.value?.prefix ?? '')
    : path.value
);

// Anywhere in the tree, and never the page the cards sit on: a group's
// overview names its folder (`::page-cards{path="/components"}`)
// now that a folder has no index page to stand on (#223), and the overview
// is one of that folder's children.
const items = computed(() =>
  navigationCardItems(
    findByPath(navigation.value ?? [], base.value),
    base.value
  ).filter((item) => item.path !== path.value)
);

/** Both come from frontmatter, which Content types as unknown. */
const descriptionOf = (item: ContentNavigationItem) =>
  typeof item.description === 'string' ? item.description : undefined;
const iconOf = (item: ContentNavigationItem) =>
  typeof item.icon === 'string' ? item.icon : undefined;
</script>

<template>
  <div
    v-if="items.length"
    class="not-typeset my-8 grid gap-4 sm:grid-cols-2"
    v-bind="interfaceLanguage"
  >
    <NuxtLink
      v-for="item in items"
      :key="item.path"
      :to="localeLink(item.path)"
    >
      <UiCard
        class="h-full transition-colors hover:border-foreground/20 hover:bg-accent/30"
      >
        <UiCardHeader>
          <Icon
            v-if="iconOf(item)"
            :name="iconOf(item)!"
            class="size-5 text-muted-foreground"
          />
          <!-- A link's label, not a heading: the cards sit wherever the
               author puts them, often straight under the page's `h1`, and an
               `h3` there breaks the outline (#223). -->
          <p
            data-slot="card-title"
            class="text-base leading-none font-semibold"
          >
            <DuxtBidi :text="item.title" />
          </p>
          <UiCardDescription v-if="descriptionOf(item)"
            ><DuxtBidi :text="descriptionOf(item)"
          /></UiCardDescription>
        </UiCardHeader>
      </UiCard>
    </NuxtLink>
  </div>
</template>
