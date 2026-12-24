<script setup lang="ts">
interface TocLink {
  id: string;
  text: string;
  depth: number;
  children?: TocLink[];
}

const props = defineProps<{ links: TocLink[]; inline?: boolean }>();

const duxt = useDuxtConfig();
const localeLink = useDuxtLink();
const site = useSiteConfig();

const headingIds = (links: TocLink[]): string[] =>
  links.flatMap((link) => [link.id, ...headingIds(link.children ?? [])]);
const ids = computed(() => headingIds(props.links));

const active = useActiveHeading(ids, duxt.toc?.scrollOffset);

// A long page has a list taller than its column. The column follows the reader:
// when the marked entry leaves it, it scrolls that entry back to the middle.
// `scrollTop` rather than `scrollIntoView`, which would move the page as well.
const list = useTemplateRef<HTMLElement>('list');
watch(
  active,
  (id) => {
    const link =
      id && list.value?.querySelector(`a[href="#${CSS.escape(id)}"]`);
    if (!link) return;
    let box = list.value!.parentElement;
    while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY))
      box = box.parentElement;
    if (!box || box === document.documentElement || box === document.body)
      return;
    const view = box.getBoundingClientRect();
    const entry = link.getBoundingClientRect();
    if (entry.top < view.top + 32 || entry.bottom > view.bottom - 32)
      box.scrollTop += entry.top - view.top - (view.height - entry.height) / 2;
  },
  { flush: 'post' }
);
</script>

<template>
  <div class="space-y-8 text-sm">
    <nav
      v-if="links?.length"
      ref="list"
      :aria-label="$t('duxt.toc.title')"
      :class="
        inline &&
        'sm:[&>ul]:grid sm:[&>ul]:grid-cols-2 sm:[&>ul]:gap-x-6 sm:[&>ul]:space-y-0'
      "
    >
      <p class="mb-3 font-medium">{{ $t('duxt.toc.title') }}</p>
      <DuxtTocList :links="links" :active="active" />
    </nav>

    <!-- The fixed link block that belongs on every page, configured once. -->
    <nav
      v-if="!inline && duxt.aside?.links?.length"
      :aria-label="duxt.aside.title || $t('duxt.defaults.aside.title')"
    >
      <p class="mb-3 font-medium">
        {{ duxt.aside.title || $t('duxt.defaults.aside.title') }}
      </p>
      <ul class="space-y-2">
        <li v-for="link in duxt.aside.links" :key="link.to">
          <NuxtLink
            :to="relativeSiteLink(localeLink(link.to), site.url)"
            :external="isAbsoluteHttpLink(link.to)"
            :rel="
              isAbsoluteHttpLink(link.to) ? 'noopener noreferrer' : undefined
            "
            :target="link.external ? '_blank' : undefined"
            class="flex items-start gap-2 text-muted-foreground transition-colors hover:text-foreground"
          >
            <!-- `mt-0.5` centres the icon on the FIRST line, not on a label
                 that wrapped onto two. -->
            <Icon
              v-if="link.icon"
              :name="link.icon"
              class="mt-0.5 size-4 shrink-0"
            />
            <!-- The arrow stays with the label's last word: as a flex sibling
                 it was pushed to the row's far edge whenever the label
                 wrapped. See DuxtLinkLabel. -->
            <span class="min-w-0">
              <DuxtLinkLabel :label="link.label" :external="link.external" />
            </span>
          </NuxtLink>
        </li>
      </ul>
    </nav>
  </div>
</template>
