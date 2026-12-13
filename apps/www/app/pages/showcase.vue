<script setup lang="ts">
import { filterShowcase, type Chip } from '../../showcase/filter';
import {
  showcaseLabels,
  showcaseLanguage,
  showcaseMessages
} from '../../showcase/messages';
import type { publishedShowcase } from '../../showcase/entries';

const { locale } = useI18n();
const text = computed(() => showcaseMessages(locale.value));
const title = computed(() => showcaseLabels[showcaseLanguage(locale.value)]);
useSeoMeta({ title, description: () => text.value.intro });

const sites = useAppConfig().wwwShowcase as ReturnType<
  typeof publishedShowcase
>;
const previews = import.meta.glob<string>(
  '../../showcase/sites/**/preview.webp',
  {
    eager: true,
    import: 'default',
    query: '?url'
  }
);
function preview(path: string) {
  return previews[`../../showcase/sites/${path}`];
}

const categories = [
  ['library', 'book-open'],
  ['framework', 'blocks'],
  ['cli', 'terminal'],
  ['product', 'box'],
  ['infrastructure', 'server'],
  ['community', 'users']
] as const;
const packageNames = [
  ...new Set(sites.flatMap(({ packages }) => packages))
].sort();
function packageLabel(name: string) {
  return name.replace('@kirchdev/duxt-', '');
}
function categoryLabel(category: string) {
  return (
    text.value.categories[categories.findIndex(([id]) => id === category)] ??
    category
  );
}
const chips = computed<{ id: Chip; label: string; icon: string }[]>(() => [
  { id: 'official', label: text.value.official, icon: 'badge-check' },
  { id: 'community', label: text.value.community, icon: 'users-round' },
  ...categories.map(([id, icon]) => ({
    id: `category:${id}` as const,
    label: categoryLabel(id),
    icon
  })),
  ...packageNames.map((name) => ({
    id: name as Chip,
    label: packageLabel(name),
    icon: 'package'
  }))
]);

const search = ref('');
const order = ref(0);
const selected = ref<Chip[]>([]);
const searchInput = useTemplateRef<HTMLInputElement>('searchInput');

const collator = computed(() => new Intl.Collator(locale.value));
const visibleSites = computed(() =>
  filterShowcase(sites, search.value, selected.value).sort((a, b) => {
    const direction = order.value % 2 === 0 ? 1 : -1;
    const name = collator.value.compare(a.name, b.name);
    const added = b.added.localeCompare(a.added);
    return direction * (order.value < 2 ? added || name : name || added);
  })
);

function multiSelection(id: Chip) {
  return selected.value.includes(id)
    ? selected.value.filter((chip) => chip !== id)
    : [...selected.value, id];
}

function count(id: Chip) {
  const others = selected.value.filter((chip) => chip !== id);
  return filterShowcase(sites, search.value, [...others, id]).length;
}

function toggle(id: Chip, event: MouseEvent) {
  selected.value =
    event.ctrlKey || event.metaKey
      ? multiSelection(id)
      : selected.value.includes(id)
        ? []
        : [id];
}

function clear() {
  search.value = '';
  selected.value = [];
}

function focusSearch(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null;
  if (
    event.key !== '/' ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    target?.closest('input, textarea, select, [contenteditable]')
  )
    return;
  event.preventDefault();
  searchInput.value?.focus();
}

onMounted(() => window.addEventListener('keydown', focusSearch));
onBeforeUnmount(() => window.removeEventListener('keydown', focusSearch));

const mosaic = computed(() =>
  Array.from(
    { length: sites.length ? 6 : 0 },
    (_, index) => sites[index % sites.length]!
  )
);
const issueForms = 'https://github.com/kirchDev/duxt/issues/new';
</script>

<template>
  <div>
    <section class="showcase-hero relative isolate border-b border-border">
      <div
        aria-hidden="true"
        class="showcase-mosaic pointer-events-none absolute inset-0 -z-10 grid grid-cols-3 gap-3 p-4"
      >
        <img
          v-for="(site, index) in mosaic"
          :key="index"
          :src="preview(site.preview)"
          width="1280"
          height="720"
          alt=""
        />
      </div>
      <div class="mx-auto max-w-4xl px-6 py-20 text-center sm:py-28">
        <h1 class="text-4xl font-bold tracking-tight sm:text-6xl">
          <span class="text-primary">{{ sites.length }}</span>
          {{ sites.length === 1 ? text.singularHero : text.hero }}
        </h1>
        <p class="mx-auto mt-5 max-w-xl text-lg text-muted-foreground">
          {{ text.intro }}
        </p>
      </div>
    </section>

    <section class="mx-auto max-w-7xl px-6 py-10" :aria-label="title">
      <div class="flex flex-wrap gap-3">
        <label class="relative min-w-48 grow">
          <span class="sr-only">{{ text.search }}</span>
          <Icon
            name="lucide:search"
            class="pointer-events-none absolute start-3 top-3 size-4 text-muted-foreground"
          />
          <input
            ref="searchInput"
            v-model="search"
            type="search"
            :placeholder="text.search"
            class="h-10 w-full rounded-md border border-input bg-background px-9 focus-visible:outline-2 focus-visible:outline-primary"
          />
          <kbd
            aria-hidden="true"
            class="pointer-events-none absolute end-3 top-2 rounded border border-border px-1 text-sm text-muted-foreground"
            >/</kbd
          >
        </label>
        <label>
          <span class="sr-only">{{ text.sort }}</span>
          <select
            v-model="order"
            class="h-10 rounded-md border border-input bg-background px-3 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <option
              v-for="(label, index) in text.order"
              :key="index"
              :value="index"
            >
              {{ label }}
            </option>
          </select>
        </label>
      </div>

      <fieldset class="mt-4">
        <legend class="sr-only">{{ text.filters }}</legend>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="chip in chips"
            :key="chip.id"
            type="button"
            :aria-pressed="selected.includes(chip.id)"
            :disabled="!selected.includes(chip.id) && count(chip.id) === 0"
            class="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-45 aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
            @click="toggle(chip.id, $event)"
          >
            <Icon :name="`lucide:${chip.icon}`" class="size-4" />
            {{ chip.label }}
            <span class="tabular-nums text-muted-foreground">{{
              count(chip.id)
            }}</span>
          </button>
        </div>
      </fieldset>

      <div class="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-2 text-sm">
        <p class="text-muted-foreground">{{ text.multi }}</p>
        <button
          v-if="search || selected.length"
          type="button"
          class="text-primary underline underline-offset-4"
          @click="clear"
        >
          {{ text.clear }}
        </button>
      </div>

      <div class="mt-8 flex justify-end">
        <a
          href="#submit"
          class="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {{ text.submit }} <Icon name="lucide:arrow-down" class="size-4" />
        </a>
      </div>

      <TransitionGroup
        name="showcase-tile"
        tag="div"
        class="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
      >
        <a
          v-for="site in visibleSites"
          :key="site.website"
          :href="site.website"
          class="group flex min-w-0 flex-col rounded-xl border border-border bg-card text-card-foreground shadow-sm hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <img
            :src="preview(site.preview)"
            :alt="site.previewAlt ?? ''"
            width="1280"
            height="720"
            class="aspect-video w-full rounded-t-xl border-b border-border object-cover"
            loading="lazy"
          />
          <div class="flex flex-1 flex-col gap-3 p-4">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                class="break-words text-base font-semibold group-hover:text-primary"
              >
                {{ site.name }}
              </h2>
              <span
                class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium"
                :class="
                  site.official
                    ? 'bg-primary/10 text-primary'
                    : 'bg-muted text-muted-foreground'
                "
              >
                <Icon
                  :name="
                    site.official ? 'lucide:badge-check' : 'lucide:users-round'
                  "
                  class="size-3"
                />
                {{ site.official ? text.official : text.community }}
              </span>
            </div>
            <p class="line-clamp-2 text-sm text-muted-foreground">
              {{ site.description }}
            </p>
            <div class="mt-auto flex flex-wrap gap-1.5 text-xs">
              <span class="rounded-md border border-border px-1.5 py-0.5">{{
                categoryLabel(site.category)
              }}</span>
              <span
                v-for="name in site.packages"
                :key="name"
                class="rounded-md bg-muted px-1.5 py-0.5"
                >{{ packageLabel(name) }}</span
              >
            </div>
            <span
              class="flex items-start gap-1.5 break-all text-xs text-muted-foreground"
            >
              <Icon name="lucide:external-link" class="size-3.5 shrink-0" />
              {{ site.website.slice(8) }}
            </span>
          </div>
        </a>
      </TransitionGroup>

      <Transition name="showcase-tile">
        <p
          v-if="!visibleSites.length"
          role="status"
          class="rounded-xl border border-dashed border-border px-4 py-12 text-center text-muted-foreground"
        >
          {{ text.empty }}
        </p>
      </Transition>

      <section
        id="submit"
        class="mt-16 scroll-mt-24 rounded-xl border border-border bg-muted/40 p-6 sm:p-8"
      >
        <h2 class="text-xl font-semibold">{{ text.submit }}</h2>
        <p class="mt-2 max-w-2xl text-sm text-muted-foreground">
          {{ text.guide }}
        </p>
        <div class="mt-4 flex flex-wrap gap-4 text-sm">
          <a
            :href="`${issueForms}?template=showcase-add.yml`"
            class="font-medium text-primary underline underline-offset-4"
            >{{ text.add }}</a
          >
          <a
            :href="`${issueForms}?template=showcase-update.yml`"
            class="font-medium text-primary underline underline-offset-4"
            >{{ text.update }}</a
          >
        </div>
      </section>
    </section>
  </div>
</template>

<style scoped>
.showcase-hero {
  background: radial-gradient(
    ellipse at 50% 0%,
    color-mix(in srgb, var(--primary) 12%, transparent),
    transparent 70%
  );
}

.showcase-mosaic {
  clip-path: inset(0);
  mask-image: radial-gradient(ellipse at center, transparent 26%, black 97%);
  opacity: 0.12;
}

.showcase-mosaic img {
  border-radius: 0.75rem;
  transform: translateY(-18%) rotate(-7deg) scale(1.05);
}

.showcase-tile-enter-active {
  transition: opacity 240ms ease 160ms;
}

.showcase-tile-leave-active {
  transition:
    opacity 160ms ease,
    transform 160ms ease;
}

.showcase-tile-enter-from,
.showcase-tile-leave-to {
  opacity: 0;
}

.showcase-tile-leave-to {
  transform: scale(0.97);
}

@media (prefers-reduced-motion: reduce) {
  .showcase-tile-enter-active,
  .showcase-tile-leave-active {
    transition: none;
  }

  .showcase-tile-leave-to {
    transform: none;
  }
}
</style>
