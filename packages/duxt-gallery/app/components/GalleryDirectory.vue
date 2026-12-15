<script setup lang="ts">
import { refDebounced } from '@vueuse/core';
import entries from '#build/duxt-gallery-entries.mjs';
import {
  chipCount,
  filterGallery,
  type GalleryChip
} from '../utils/gallery-filter';
import {
  galleryLabel,
  galleryMessages,
  websiteKind
} from '../utils/gallery-messages';

const { locale } = useI18n();
const config = useAppConfig().gallery;

defineSlots<{
  'submission-media'?: (props: {
    previews: string[];
    placement: 'dialog' | 'card';
  }) => unknown;
}>();
const text = computed(() => galleryMessages(locale.value, config.messages));
const title = computed(() => text.value.title);
useSeoMeta({ title, description: () => text.value.intro });

const kinds = config.kinds ?? [websiteKind];
const categories = config.categories ?? [];
const facets = {
  kind: true,
  category: true,
  official: false,
  packages: true,
  ...config.facets
};
const packageNames = [
  ...new Set(entries.flatMap(({ packages }) => packages))
].sort();
const categoryById = new Map(
  categories.map((category) => [category.id, category])
);
const kindById = new Map(kinds.map((kind) => [kind.id, kind]));
function packageLabel(name: string) {
  const prefix = config.packageLabelPrefix;
  return prefix && name.startsWith(prefix) ? name.slice(prefix.length) : name;
}
function categoryLabel(id: string) {
  return galleryLabel(categoryById.get(id)?.label, locale.value, id);
}
function kindLabel(id: string) {
  return galleryLabel(kindById.get(id)?.label, locale.value, id);
}
const chips = computed<(GalleryChip & { label: string; icon: string })[]>(
  () => [
    ...(facets.official
      ? [
          {
            facet: 'official' as const,
            value: 'official',
            label: text.value.official,
            icon: 'lucide:badge-check'
          },
          {
            facet: 'official' as const,
            value: 'community',
            label: text.value.community,
            icon: 'lucide:users-round'
          }
        ]
      : []),
    ...(facets.kind
      ? kinds.map(({ id, icon }) => ({
          facet: 'kind' as const,
          value: id,
          label: kindLabel(id),
          icon
        }))
      : []),
    ...(facets.category
      ? categories.map(({ id, icon }) => ({
          facet: 'category' as const,
          value: id,
          label: categoryLabel(id),
          icon
        }))
      : []),
    ...(facets.packages
      ? packageNames.map((value) => ({
          facet: 'packages' as const,
          value,
          label: packageLabel(value),
          icon: 'lucide:package'
        }))
      : [])
  ]
);

const search = ref('');
// The grid follows the search once typing pauses, not on every key: each
// keystroke otherwise started a new round of cards leaving and arriving.
const query = refDebounced(search, 150);
const sortFields = [
  ['added', 'calendar-days'],
  ['name', 'arrow-down-a-z']
] as const;
type SortField = (typeof sortFields)[number][0];
const sortField = ref<SortField>('added');
const descending = ref(true);
watch(sortField, (field) => (descending.value = field === 'added'));
const sortIndex = computed(() =>
  sortFields.findIndex(([field]) => field === sortField.value)
);
const sortIcon = computed(() => sortFields[sortIndex.value]![1]);
const sortLabel = computed(() => text.value.sortFields[sortIndex.value]);
const selected = ref<GalleryChip[]>([]);
const searchInput = useTemplateRef<HTMLInputElement>('searchInput');

const collator = computed(() => new Intl.Collator(locale.value));
const visibleEntries = computed(() =>
  filterGallery(entries, query.value, selected.value, facets.kind).sort(
    (a, b) => {
      const name = collator.value.compare(a.name, b.name);
      const added = a.added.localeCompare(b.added);
      const order = sortField.value === 'added' ? added || name : name || added;
      return descending.value ? -order : order;
    }
  )
);

function chipKey({ facet, value }: GalleryChip) {
  return `${facet}:${value}`;
}

function isSelected(chip: GalleryChip) {
  return selected.value.some((other) => chipKey(chip) === chipKey(other));
}

function count(chip: GalleryChip) {
  return chipCount(entries, query.value, selected.value, chip, facets.kind);
}

function toggle(chip: GalleryChip, event: MouseEvent) {
  const active = isSelected(chip);
  selected.value =
    event.ctrlKey || event.metaKey
      ? active
        ? selected.value.filter((other) => chipKey(chip) !== chipKey(other))
        : [...selected.value, chip]
      : active
        ? []
        : [chip];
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
    { length: entries.length ? 10 : 0 },
    (_, index) => entries[index % entries.length]!
  )
);
const submission = config.submission?.url;
const scenePreviews = entries.slice(0, 2).map((entry) => entry.preview);
const emptyMessage = computed(() =>
  entries.length ? text.value.empty : text.value.noEntries
);
const entryKey = (entry: (typeof entries)[number]) => entry.website ?? entry.id;
const submitOpen = ref(false);

/*
 * The strip falls between rows because 24 fills whole rows at every
 * breakpoint. Require 12 more entries before it so it stays clear of the
 * closing tile.
 */
const bandEvery = 24;
const tiles = computed(() =>
  visibleEntries.value.flatMap((entry, index) => {
    const shown = index + 1;
    const band =
      submission &&
      shown % bandEvery === 0 &&
      visibleEntries.value.length - shown >= 12;
    return [
      { key: entryKey(entry), entry },
      ...(band ? [{ key: `#band-${shown}`, entry: undefined }] : [])
    ];
  })
);

/*
 * Tiles that stay slide to their new cells, tiles that go fade out, tiles that
 * come fade in (the timing is in the styles below).
 *
 * A leaving tile is lifted out of the flow and fades WHERE IT STOOD. Where it
 * stood has to be read before the grid is rearranged: by the time a tile
 * starts to leave, the tiles that stay already sit in their new cells, and the
 * leaving one, measured then, was pinned over one of them.
 */
const placed = new Map<string, DOMRect>();
watch(
  () => visibleEntries.value.map(entryKey).join(' '),
  () => {
    placed.clear();
    for (const tile of grid.value?.children ?? []) {
      const element = tile as HTMLElement;
      if (!element.dataset.tile) continue;
      placed.set(
        element.dataset.tile,
        new DOMRect(
          element.offsetLeft,
          element.offsetTop,
          element.offsetWidth,
          element.offsetHeight
        )
      );
    }
  },
  { flush: 'pre' }
);
function pin(tile: Element) {
  const element = tile as HTMLElement;
  const at = placed.get(element.dataset.tile ?? '');
  if (!at) return;
  Object.assign(element.style, {
    position: 'absolute',
    left: `${at.x}px`,
    top: `${at.y}px`,
    width: `${at.width}px`,
    height: `${at.height}px`
  });
}

/*
 * The grid's height is animated as a real height: growing happens at once,
 * shrinking is eased, so the footer does not jump while cards fade out.
 */
const grid = useTemplateRef<HTMLElement>('grid');
const gridHeight = ref(0);
const gridDuration = ref('0ms');
let gridObserver: ResizeObserver | undefined;
onMounted(() => {
  gridObserver = new ResizeObserver(([entry]) => {
    const next = Math.round(entry!.borderBoxSize[0]!.blockSize);
    gridDuration.value = next > gridHeight.value ? '0ms' : '320ms';
    gridHeight.value = next;
  });
  if (grid.value) gridObserver.observe(grid.value);
});
onBeforeUnmount(() => gridObserver?.disconnect());
const shellStyle = computed(() =>
  gridHeight.value
    ? {
        height: `${gridHeight.value}px`,
        transitionDuration: gridDuration.value
      }
    : undefined
);
</script>

<template>
  <div>
    <section
      class="showcase-hero relative isolate overflow-hidden"
      :aria-label="title"
    >
      <div
        aria-hidden="true"
        class="showcase-mosaic pointer-events-none absolute inset-x-0 top-0 -z-10 flex flex-col gap-3 py-3"
      >
        <div
          v-for="row in 2"
          :key="row"
          class="showcase-drift flex w-max gap-3"
        >
          <img
            v-for="(entry, index) in [...mosaic, ...mosaic]"
            :key="index"
            :src="entry.preview"
            width="1280"
            height="720"
            alt=""
            class="aspect-video w-44 rounded-lg border border-border object-cover sm:w-56"
          />
        </div>
      </div>
      <div class="mx-auto max-w-4xl px-6 pt-16 text-center sm:pt-24">
        <h1 class="text-3xl font-bold tracking-tight sm:text-5xl">
          <span class="text-primary">{{ entries.length }}</span>
          {{ entries.length === 1 ? text.singularHero : text.hero }}
        </h1>
        <p
          v-if="text.intro"
          class="mx-auto mt-4 max-w-xl text-muted-foreground sm:text-lg"
        >
          {{ text.intro }}
        </p>
      </div>
      <div class="mx-auto max-w-5xl px-6 pt-8 pb-6">
        <div class="mx-auto flex max-w-3xl flex-wrap justify-center gap-2">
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
              class="h-10 w-full rounded-md border border-input bg-background px-9 focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-search-cancel-button]:cursor-pointer"
            />
            <kbd
              aria-hidden="true"
              class="pointer-events-none absolute end-3 top-2 rounded border border-border px-1 text-sm text-muted-foreground"
              >/</kbd
            >
          </label>
          <div class="flex gap-2">
            <UiSelect v-model="sortField">
              <UiSelectTrigger
                :aria-label="text.sort"
                class="!h-10 w-40 shrink-0 justify-between gap-2"
              >
                <span class="flex items-center gap-2">
                  <Icon :name="`lucide:${sortIcon}`" class="size-4" />
                  {{ sortLabel }}
                </span>
              </UiSelectTrigger>
              <UiSelectContent>
                <UiSelectItem
                  v-for="([field, icon], index) in sortFields"
                  :key="field"
                  :value="field"
                >
                  <span class="flex items-center gap-2">
                    <Icon :name="`lucide:${icon}`" class="size-4" />
                    {{ text.sortFields[index] }}
                  </span>
                </UiSelectItem>
              </UiSelectContent>
            </UiSelect>
            <UiButton
              variant="outline"
              size="icon-lg"
              :aria-label="descending ? text.descending : text.ascending"
              :title="descending ? text.descending : text.ascending"
              @click="descending = !descending"
            >
              <Icon
                :name="
                  descending
                    ? 'lucide:arrow-down-wide-narrow'
                    : 'lucide:arrow-up-narrow-wide'
                "
              />
            </UiButton>
          </div>
        </div>

        <!-- A second click in quick succession is a double click to the browser,
             which selects the word under it; `select-none` alone did not stop
             that in every browser, so the default of such a press is dropped. -->
        <fieldset
          v-if="chips.length"
          class="mt-5 select-none"
          aria-describedby="showcase-multi"
          @mousedown="$event.detail > 1 && $event.preventDefault()"
        >
          <legend class="sr-only">{{ text.filters }}</legend>
          <p id="showcase-multi" class="sr-only">{{ text.multi }}</p>
          <div class="flex flex-wrap justify-center gap-1.5">
            <button
              v-for="chip in chips"
              :key="chipKey(chip)"
              type="button"
              :aria-pressed="isSelected(chip)"
              :disabled="!isSelected(chip) && count(chip) === 0"
              :title="text.multi"
              class="inline-flex cursor-pointer select-none items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs font-medium hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-45 aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
              @click="toggle(chip, $event)"
            >
              <Icon :name="chip.icon" class="size-3.5" />
              {{ chip.label }}
              <span class="tabular-nums text-muted-foreground">{{
                count(chip)
              }}</span>
            </button>
          </div>
          <!-- Its own row, so the chips never move when it appears. -->
          <div class="mt-2 flex justify-center">
            <button
              type="button"
              :class="{ invisible: !search && !selected.length }"
              class="inline-flex cursor-pointer select-none items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
              @click="clear"
            >
              <Icon name="lucide:x" class="size-3.5" />
              {{ text.clear }}
            </button>
          </div>
        </fieldset>
      </div>
    </section>

    <section class="mx-auto max-w-7xl px-6 pb-10">
      <div v-if="submission" class="flex justify-end">
        <DuxtDialogDrawer
          v-model:open="submitOpen"
          :title="text.ask"
          :description="text.guide"
          content-class="sm:max-w-md"
        >
          <template #trigger>
            <UiButton size="sm" variant="outline">
              <Icon name="lucide:plus" />
              {{ text.submit }}
            </UiButton>
          </template>
          <template v-if="$slots['submission-media']" #media>
            <div
              class="showcase-glow flex justify-center bg-card px-12 pt-6 pb-2"
            >
              <slot
                name="submission-media"
                :previews="scenePreviews"
                placement="dialog"
              />
            </div>
          </template>
          <template #footer>
            <UiButton as-child class="w-full">
              <a :href="submission" target="_blank" rel="noopener">
                <Icon name="lucide:plus" />
                <span><DuxtLinkLabel :label="text.add" external /></span>
              </a>
            </UiButton>
          </template>
        </DuxtDialogDrawer>
      </div>

      <p
        role="status"
        :class="
          submission || visibleEntries.length
            ? 'sr-only'
            : 'py-6 text-center text-muted-foreground'
        "
      >
        {{ visibleEntries.length ? '' : emptyMessage }}
      </p>
      <div class="showcase-shell mt-4" :style="shellStyle">
        <div
          ref="grid"
          :style="{ '--count': visibleEntries.length }"
          class="showcase-grid relative grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          <TransitionGroup name="tile" @before-leave="pin">
            <!-- Fragments inside TransitionGroup caused hydration to mix up
                 the cards. Use one flat list for cards and strips. -->
            <component
              :is="entry ? (entry.website ? 'a' : 'article') : 'aside'"
              v-for="{ key, entry } in tiles"
              :key="key"
              :data-tile="key"
              v-bind="
                entry
                  ? entry.website
                    ? { href: entry.website, target: '_blank', rel: 'noopener' }
                    : {}
                  : { 'aria-label': text.ask }
              "
              :class="
                entry
                  ? [
                      'showcase-site group flex min-w-0 flex-col rounded-xl border border-border bg-card text-card-foreground shadow-sm',
                      entry.website &&
                        'hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                    ]
                  : 'showcase-band col-span-full flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-border bg-card px-5 py-4'
              "
            >
              <template v-if="entry">
                <img
                  :src="entry.preview"
                  :alt="entry.previewAlt ?? ''"
                  width="1280"
                  height="720"
                  class="aspect-video w-full rounded-t-xl border-b border-border object-cover"
                  loading="lazy"
                />
                <div class="flex flex-1 flex-col gap-3 p-4">
                  <div
                    class="flex flex-wrap items-baseline justify-between gap-2"
                  >
                    <h2
                      class="break-words text-base font-semibold group-hover:text-primary"
                    >
                      {{ entry.name }}
                    </h2>
                    <span
                      v-if="facets.official"
                      class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium"
                      :class="
                        entry.official
                          ? 'bg-primary/10 text-primary'
                          : 'bg-muted text-muted-foreground'
                      "
                    >
                      <Icon
                        :name="
                          entry.official
                            ? 'lucide:badge-check'
                            : 'lucide:users-round'
                        "
                        class="size-3"
                      />
                      {{ entry.official ? text.official : text.community }}
                    </span>
                  </div>
                  <p class="line-clamp-2 text-sm text-muted-foreground">
                    {{ entry.description }}
                  </p>
                  <div class="mt-auto flex flex-wrap gap-1.5 text-xs">
                    <span
                      v-if="facets.kind"
                      class="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-0.5"
                    >
                      <Icon
                        :name="kindById.get(entry.kind)?.icon ?? 'lucide:box'"
                        class="size-3"
                      />
                      {{ kindLabel(entry.kind) }}
                    </span>
                    <span
                      v-if="entry.category && facets.category"
                      class="rounded-md border border-border px-1.5 py-0.5"
                      >{{ categoryLabel(entry.category) }}</span
                    >
                    <span
                      v-for="name in facets.packages ? entry.packages : []"
                      :key="name"
                      class="rounded-md bg-muted px-1.5 py-0.5"
                      >{{ packageLabel(name) }}</span
                    >
                  </div>
                  <span
                    v-if="entry.website"
                    class="break-all text-xs text-muted-foreground"
                  >
                    <DuxtLinkLabel :label="entry.website.slice(8)" external />
                  </span>
                </div>
              </template>
              <template v-else>
                <Icon name="lucide:plus" class="size-5 shrink-0 text-primary" />
                <p class="min-w-0 flex-1 text-sm">
                  <span class="font-semibold">{{ text.ask }}</span>
                  {{ ' ' }}
                  <span class="text-muted-foreground">{{ text.bandHint }}</span>
                </p>
                <UiButton size="sm" @click="submitOpen = true">
                  <Icon name="lucide:plus" />
                  {{ text.bandAction }}
                </UiButton>
              </template>
            </component>
            <!-- Keyed by the count it is placed for: when the count moves it,
                   the old tile fades out where it stood and the new one in. -->
            <section
              v-if="submission"
              id="submit"
              :key="`#submit-${visibleEntries.length}`"
              :data-tile="`#submit-${visibleEntries.length}`"
              aria-labelledby="showcase-submit"
              class="showcase-submit @container min-h-[22.5rem] scroll-mt-24"
            >
              <div
                class="showcase-glow flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card @lg:flex-row @lg:items-center @lg:gap-6 @lg:p-6 @4xl:gap-12 @4xl:px-10"
              >
                <slot
                  name="submission-media"
                  :previews="scenePreviews"
                  placement="card"
                />
                <div class="flex flex-1 flex-col gap-2 p-4 @lg:p-0">
                  <h2
                    id="showcase-submit"
                    class="text-base font-semibold @lg:text-xl"
                  >
                    {{ visibleEntries.length ? text.ask : text.none }}
                  </h2>
                  <p
                    class="line-clamp-3 max-w-xl text-sm text-muted-foreground @lg:line-clamp-none"
                    :title="text.guide"
                  >
                    {{ text.guide }}
                  </p>
                  <div class="mt-auto flex flex-wrap gap-2 pt-2 @lg:mt-2">
                    <UiButton as-child size="sm">
                      <a :href="submission" target="_blank" rel="noopener">
                        <Icon name="lucide:plus" />
                        <span
                          ><DuxtLinkLabel :label="text.add" external
                        /></span>
                      </a>
                    </UiButton>
                  </div>
                </div>
              </div>
            </section>
          </TransitionGroup>
        </div>
      </div>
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

.showcase-shell {
  transition-property: height;
  transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
}

.showcase-glow {
  background-image: radial-gradient(
    circle at 50% 20%,
    color-mix(in srgb, var(--primary) 16%, transparent),
    transparent 60%
  );
}

@container (min-width: 32rem) {
  .showcase-glow {
    background-image: radial-gradient(
      circle at 20% 50%,
      color-mix(in srgb, var(--primary) 16%, transparent),
      transparent 60%
    );
  }
}

.showcase-mosaic {
  mask-image: linear-gradient(to bottom, black, transparent 85%);
  opacity: 0.12;
}

/* Each row holds its images twice, so sliding by half loops seamlessly. */
.showcase-drift {
  animation: showcase-drift 90s linear infinite;
}

.showcase-drift:nth-child(2) {
  animation-direction: reverse;
  margin-inline-start: -6rem;
}

@keyframes showcase-drift {
  to {
    transform: translateX(-50%);
  }
}

/*
 * A leaving tile is taken out of the flow and fades where it stood, while the
 * tiles that stay move to their new cells at once. It goes underneath them, so
 * it is covered rather than drawn across the tile now standing there.
 */
.showcase-grid > * {
  position: relative;
  z-index: 1;
}

.tile-leave-active {
  z-index: 0;
  pointer-events: none;
  transition:
    opacity 0.15s ease-in,
    scale 0.15s ease-in;
}

.tile-enter-active {
  transition:
    opacity 0.25s ease-out 0.05s,
    scale 0.25s ease-out 0.05s;
}

/* A tile that stays slides to its new cell rather than jumping there. */
.tile-move {
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.tile-enter-from,
.tile-leave-to {
  opacity: 0;
  scale: 0.97;
}

/*
 * The submit tile fills what is left of the last row, or the whole row where
 * the last one is full or nothing matched. It reads the count of visible
 * entries, so the server render already sizes it.
 */
.showcase-submit {
  grid-column: 1 / -1;
}

@media (min-width: 40rem) {
  .showcase-submit {
    grid-column: span calc(2 - mod(var(--count), 2));
  }
}

@media (min-width: 64rem) {
  .showcase-submit {
    grid-column: span calc(3 - mod(var(--count), 3));
  }
}

@media (min-width: 80rem) {
  .showcase-submit {
    grid-column: span calc(4 - mod(var(--count), 4));
  }
}

@media (prefers-reduced-motion: reduce) {
  .showcase-drift {
    animation: none;
  }

  .showcase-shell,
  .tile-enter-active,
  .tile-leave-active,
  .tile-move {
    transition: none;
  }
}
</style>
