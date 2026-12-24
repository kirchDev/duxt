<script setup lang="ts">
import type { DuxtTocLink } from '@duxt/utils/page-controls';
// The page's outline in the end-side sidebar below `xl`, drawn the way the
// start-side menu draws the navigation: a head row as tall as the header, the
// sections as entries of their own, the headings under them on a line, the
// current one marked on it, and the site's fixed links in the foot. One line
// per entry — a heading that wrapped made the list read as running text.
const props = defineProps<{ links: DuxtTocLink[] }>();

const duxt = useDuxtConfig();
const localeLink = useDuxtLink();
const site = useSiteConfig();

const headingIds = (links: DuxtTocLink[]): string[] =>
  links.flatMap((link) => [link.id, ...headingIds(link.children ?? [])]);
const ids = computed(() => headingIds(props.links));
const active = useActiveHeading(ids, duxt.toc?.scrollOffset);

// A section is lit while the reader is in it or in one of its headings.
const holds = (link: DuxtTocLink): boolean =>
  link.id === active.value || (link.children ?? []).some(holds);

// Deeper headings flatten onto the section's line: a phone has no width for
// a second step in.
const under = (link: DuxtTocLink): DuxtTocLink[] =>
  (link.children ?? []).flatMap((child) => [child, ...under(child)]);
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <p
      class="flex h-14 shrink-0 items-center border-b px-4 pe-14 text-sm font-semibold"
    >
      {{ $t('duxt.toc.title') }}
    </p>

    <nav
      :aria-label="$t('duxt.toc.title')"
      class="min-h-0 flex-1 overflow-y-auto p-2 text-sm"
    >
      <ul class="space-y-1">
        <li v-for="link in links" :key="link.id">
          <a
            :href="`#${link.id}`"
            :aria-current="link.id === active ? 'location' : undefined"
            class="flex rounded-md px-3 py-1.5 font-medium transition-colors hover:bg-accent"
            :class="holds(link) ? 'text-primary' : 'text-foreground'"
          >
            <span class="truncate" :title="link.text"
              ><DuxtBidi :text="link.text"
            /></span>
          </a>
          <ul
            v-if="link.children?.length"
            class="mt-0.5 ms-4.5 space-y-0.5 border-s"
          >
            <li v-for="child in under(link)" :key="child.id">
              <a
                :href="`#${child.id}`"
                :aria-current="child.id === active ? 'location' : undefined"
                class="-ms-px flex rounded-e-md border-s px-3 py-1.5 transition-colors hover:bg-accent"
                :class="
                  child.id === active
                    ? 'border-primary font-medium text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                "
              >
                <span class="truncate" :title="child.text">{{
                  child.text
                }}</span>
              </a>
            </li>
          </ul>
        </li>
      </ul>
    </nav>

    <!-- The fixed link block the contents column ends with, configured once. -->
    <nav
      v-if="duxt.aside?.links?.length"
      :aria-label="duxt.aside.title || $t('duxt.defaults.aside.title')"
      class="shrink-0 border-t p-2 text-sm"
    >
      <ul class="space-y-0.5">
        <li v-for="link in duxt.aside.links" :key="link.to">
          <NuxtLink
            :to="relativeSiteLink(localeLink(link.to), site.url)"
            :external="isAbsoluteHttpLink(link.to)"
            :rel="
              isAbsoluteHttpLink(link.to) ? 'noopener noreferrer' : undefined
            "
            :target="link.external ? '_blank' : undefined"
            class="flex items-center gap-2 rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <Icon v-if="link.icon" :name="link.icon" class="size-4 shrink-0" />
            <span class="min-w-0 truncate">
              <DuxtLinkLabel :label="link.label" :external="link.external" />
            </span>
          </NuxtLink>
        </li>
      </ul>
    </nav>
  </div>
</template>
