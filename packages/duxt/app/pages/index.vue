<script setup lang="ts">
const duxt = useDuxtConfig();
const localeLink = useDuxtLink();
const { t } = useI18n();

/**
 * Where a hero button goes when the config did not say — the same fallback
 * `index.vue` and `DuxtHeader` use, because the layer cannot know what a
 * consumer called its first page.
 */
const firstSection = computed(
  () => menuAnchor(duxt.sections?.[0] ?? {}) ?? '/'
);
const actionTarget = (action: DuxtResolved<DuxtAction>) =>
  action.to ?? firstSection.value;

const landing = computed(() => duxt.landing);

if (import.meta.dev && (landing.value?.actions?.length ?? 0) > 2)
  console.warn('[duxt] Use at most two actions in duxt.landing.actions.');

/**
 * The badge, in either of its two shapes. A string is the label and nothing
 * else; an object may carry an icon, a colour and a link.
 */
const badge = computed(() => {
  const value = landing.value?.badge as
    | string
    | DuxtResolved<DuxtBadge>
    | undefined;

  if (!value) return undefined;

  const resolved = typeof value === 'string' ? { label: value } : value;

  // `{version}` in the label reads the site's own `version`. A release badge
  // wants the number, and a number typed out here is a second copy of what
  // `version` already holds — wrong from the next release onwards.
  return {
    ...resolved,
    label: String(resolved.label ?? '').replace(
      '{version}',
      String(duxt.version ?? '')
    )
  };
});

/**
 * `<component :is>` needs the COMPONENT, not its name: handed the string
 * `'NuxtLink'` Vue renders an unknown `<NuxtLink>` element, which the browser
 * shows and nobody can click.
 */
const linkComponent = resolveComponent('NuxtLink');

/**
 * The tabs of the big window.
 *
 * `demo` is the tabbed form and wins where it is set; `preview` is the same
 * idea with one page, and is what a site that has already configured
 * `index.vue` still has. Neither: the first section, framed — the window is the
 * one band worth drawing on a claim as thin as "there is a site behind this".
 */
const demoTabs = computed<readonly DuxtResolved<DuxtDemoTab>[]>(() => {
  const tabs = landing.value?.demo?.tabs;
  if (tabs?.length) return tabs;

  const preview = landing.value?.preview;
  // A preview pointed at the root would frame this very page, which nests the
  // landing page inside itself.
  const to =
    preview?.to && preview.to !== '/' ? preview.to : firstSection.value;

  return [{ label: t('duxt.defaults.landing.preview'), to }];
});

/**
 * A terminal is as tall as its transcript, and a transcript's lines are short:
 * at the full container width the window is mostly empty space to the right.
 * Terminal-only demos take a reading width instead; a page needs the room.
 */
const terminalOnly = computed(() =>
  demoTabs.value.every((tab) => !('to' in tab))
);

const demoHeight = computed(
  () => landing.value?.demo?.height ?? landing.value?.preview?.height
);

/**
 * The screenshot half of `preview`, which only the single-page form has.
 *
 * A poster is a picture of ONE page, so a tab bar cannot carry one: it would be
 * right for the first tab and a lie for the other three. A site that configured
 * `demo` has said it wants the live thing anyway.
 */
const poster = computed(() =>
  landing.value?.demo?.tabs?.length ? undefined : landing.value?.preview
);

const featureGridKey = Symbol('features');

/**
 * The bands, each carrying the ROW it starts at rather than its own position.
 *
 * The sides alternate down the page, and a band decides its side from the
 * number it is handed. A split try-it client draws two rows inside one band, so
 * a count of bands puts every band after it back on the side the row above just
 * used — the alternation stops halfway down the page, which is exactly what it
 * did. Counting rows carries it across.
 */
const bands = computed(() => {
  let row = 0;

  const showcase = landing.value?.showcase ?? [];
  const before = showcase.filter((band) => !band.afterFeatures);
  const after = showcase.filter((band) => band.afterFeatures);

  return [...before, null, ...after].map((band) => {
    if (!band) return null;
    const index = row;
    row += duxtShowcaseRows(band);
    return { showcase: band, index };
  });
});

useSeoMeta({
  title: duxt.title,
  description: landing.value?.description,
  // The landing page is the site, not an article under it.
  ogType: 'website'
});

defineOgImage('Duxt', {
  title: landing.value?.headline ?? duxt.title,
  description: landing.value?.description,
  site: duxt.title,
  version: duxt.version ?? '',
  ...duxtOgBrand(duxt)
});
</script>

<template>
  <div :data-duxt-landing="landing?.wide ? 'wide' : 'contained'">
    <!-- A short demo leaves space below it before the showcase. The header
         is h-14 plus its border. -->
    <div class="min-h-[calc(100svh-3.5rem-1px)]">
      <!-- HERO. Three layers behind the words, all of them `aria-hidden` and
         none of them able to take a click: the grid, two colour washes and a
         fade into the page below. They are a background, not content.
         
         The washes are `blur-3xl` circles rather than an image: they are
         right in both themes because they are the theme's own primary colour
         at 20% over the theme's own background, and they cost no request. -->
      <section
        class="relative isolate overflow-hidden lg:grid lg:min-h-[calc(66svh-3.5rem-1px)] lg:items-center lg:[--duxt-hero-gap:clamp(1.25rem,calc(5svh-1.6rem),2.5rem)]"
      >
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-0 -z-10"
        >
          <div
            class="absolute inset-0 bg-[linear-gradient(to_right,var(--color-border)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-border)_1px,transparent_1px)] bg-[size:3rem_3rem] opacity-40 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]"
          />
          <div
            class="absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-primary/20 blur-3xl"
          />
          <div
            class="absolute top-20 -right-32 size-[28rem] rounded-full bg-primary/10 blur-3xl"
          />
          <!-- The bottom edge. Without it the grid stops on a hard line across
             the page, which reads as a section border nobody drew. -->
          <div
            class="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-background"
          />
        </div>

        <div
          class="mx-auto max-w-5xl px-4 pt-8 pb-6 text-center sm:pt-20 sm:pb-8 lg:py-[calc(var(--duxt-hero-gap)+1.5rem)]"
        >
          <!-- `as-child` around a link when the badge points somewhere: a pill
             a reader can click has to BE the anchor, not sit inside one, or
             the hover and focus rings belong to two different boxes. -->
          <UiBadge
            v-if="badge"
            :variant="badge.variant ?? 'secondary'"
            class="mb-4 lg:mb-(--duxt-hero-gap)"
            :as-child="Boolean(badge.to)"
          >
            <NuxtLink
              v-if="badge.to"
              :to="localeLink(badge.to)"
              :target="badge.external ? '_blank' : undefined"
              :rel="badge.external ? 'noopener' : undefined"
            >
              <Icon v-if="badge.icon" :name="badge.icon" class="size-3" />
              {{ badge.label }}
            </NuxtLink>

            <template v-else>
              <Icon v-if="badge.icon" :name="badge.icon" class="size-3" />
              {{ badge.label }}
            </template>
          </UiBadge>

          <h1
            class="text-4xl font-semibold tracking-tight text-balance sm:text-6xl lg:text-[clamp(3.75rem,6svh,4.5rem)]"
          >
            {{ landing?.headline ?? duxt.title }}
          </h1>

          <p
            v-if="landing?.description"
            class="mx-auto mt-4 max-w-2xl text-base text-muted-foreground text-pretty sm:text-xl lg:mt-(--duxt-hero-gap)"
          >
            {{ landing.description }}
          </p>

          <div
            v-if="landing?.actions?.length"
            class="mt-6 flex flex-wrap items-center justify-center gap-3 lg:mt-(--duxt-hero-gap)"
          >
            <UiButton
              v-for="(action, index) in landing?.actions ?? []"
              :key="index"
              as-child
              size="lg"
              :variant="action.variant ?? 'default'"
            >
              <NuxtLink
                :to="localeLink(actionTarget(action))"
                :target="action.external ? '_blank' : undefined"
                :rel="action.external ? 'noopener' : undefined"
              >
                <Icon v-if="action.icon" :name="action.icon" class="size-4" />
                {{ action.label }}
              </NuxtLink>
            </UiButton>
          </div>

          <DuxtLandingCommand
            v-if="landing?.command"
            :command="landing.command"
            class="mt-5 lg:mt-(--duxt-hero-gap)"
          />

          <!-- THE NUMBERS. A <dl>, because that is what a value and the words
             naming it are — and it is what puts "7" and "locales" in one entry
             for a screen reader rather than two adjacent strings.

             WRAPPED, not gridded. A grid needs its column count written down,
             and the count is the SITE's: three true numbers beat four with a
             filler in the fourth, and the next site along may have two or five.
             A row that wraps and centres is right for all of them;
             `sm:grid-cols-4` was right for exactly one and left a hole
             otherwise. -->
          <dl
            v-if="landing?.stats?.length"
            class="mx-auto mt-6 flex max-w-3xl flex-wrap items-start justify-center gap-x-4 gap-y-4 sm:gap-x-14 lg:mt-[calc(var(--duxt-hero-gap)+0.5rem)]"
          >
            <div
              v-for="stat in landing.stats"
              :key="stat.value"
              class="text-center sm:min-w-28"
            >
              <dt class="sr-only">{{ stat.label }}</dt>
              <dd>
                <span
                  class="block text-2xl font-semibold tracking-tight sm:text-3xl"
                >
                  {{ stat.value }}
                </span>
                <span
                  aria-hidden="true"
                  class="mt-1 flex items-center justify-center gap-1.5 text-xs text-muted-foreground"
                >
                  <Icon v-if="stat.icon" :name="stat.icon" class="size-3.5" />
                  {{ stat.label }}
                </span>
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <!-- THE LIVE DEMO. Not a picture of the documentation — the
         documentation, in a frame, operable, with a tab bar over it: the
         reader flips between the guide, the API reference and the changelog
         without leaving this page. -->
      <section
        class="mx-auto max-w-(--duxt-container-width) px-4 pb-8 sm:pb-12 lg:px-8"
        aria-labelledby="duxt-demo"
      >
        <h2 id="duxt-demo" class="sr-only">
          {{ $t('duxt.defaults.landing.demoTitle') }}
        </h2>

        <DuxtLiveWindow
          :class="{ 'mx-auto max-w-4xl': terminalOnly }"
          :tabs="demoTabs"
          :height="demoHeight"
          :poster="poster?.src"
          :poster-dark="poster?.srcDark"
          :poster-alt="poster?.alt"
          :live="poster?.live ?? true"
          prefetch
        />
      </section>
    </div>

    <!-- THE BANDS. Separated by their own spacing rather than by a rule: a
         line across the page between two halves of one argument cuts the
         argument up. -->
    <template
      v-for="band in bands"
      :key="band?.showcase.title ?? featureGridKey"
    >
      <DuxtLandingShowcase
        v-if="band"
        :showcase="band.showcase"
        :index="band.index"
      >
        <template v-if="$slots.operation" #operation="operation">
          <slot name="operation" v-bind="operation" />
        </template>
      </DuxtLandingShowcase>

      <section
        v-else-if="landing?.features?.length"
        class="mx-auto max-w-(--duxt-container-width) px-4 py-12 sm:py-16 lg:px-8"
        aria-labelledby="duxt-features"
      >
        <slot
          name="features"
          :features="landing.features"
          :title="
            landing.featuresTitle || $t('duxt.defaults.landing.featuresTitle')
          "
          heading-id="duxt-features"
        >
          <h2
            id="duxt-features"
            :class="
              landing.featuresTitle
                ? 'mb-10 text-center text-2xl font-semibold tracking-tight text-balance'
                : 'sr-only'
            "
          >
            {{
              landing.featuresTitle || $t('duxt.defaults.landing.featuresTitle')
            }}
          </h2>

          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <!-- A card with a `to` is a LINK, not a card containing one: a reader
               aims at the card, and a hit area that is only the title is a hit
               area that gets missed. -->
            <component
              :is="feature.to ? linkComponent : 'div'"
              v-for="feature in landing.features"
              :key="feature.title"
              :to="feature.to ? localeLink(feature.to) : undefined"
              :target="feature.external ? '_blank' : undefined"
              :rel="feature.external ? 'noopener' : undefined"
              class="group"
            >
              <UiCard
                class="h-full transition-colors"
                :class="
                  feature.to
                    ? 'group-hover:border-foreground/20 group-hover:bg-muted/30'
                    : ''
                "
              >
                <UiCardHeader>
                  <span
                    v-if="feature.icon"
                    class="mb-1 flex size-9 items-center justify-center rounded-lg border bg-muted/50"
                  >
                    <Icon :name="feature.icon" class="size-4.5 text-primary" />
                  </span>

                  <UiCardTitle class="flex items-center gap-1.5 text-base">
                    {{ feature.title }}
                    <Icon
                      v-if="feature.to"
                      :name="
                        feature.external
                          ? 'lucide:arrow-up-right'
                          : 'lucide:arrow-right'
                      "
                      class="size-3.5 text-muted-foreground rtl:-scale-x-100 transition-transform ltr:group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5"
                    />
                  </UiCardTitle>

                  <UiCardDescription class="text-pretty">
                    {{ feature.description }}
                  </UiCardDescription>
                </UiCardHeader>
              </UiCard>
            </component>
          </div>
        </slot>
      </section>
    </template>

    <section
      v-if="landing?.highlights?.length || landing?.highlightGroups?.length"
      class="border-t bg-muted/20"
      :class="{ 'duxt-flush-footer': !landing.closing }"
      :aria-labelledby="landing.highlightsTitle ? 'duxt-highlights' : undefined"
    >
      <div
        class="mx-auto max-w-(--duxt-container-width) px-4 py-12 sm:py-16 lg:px-8"
      >
        <h2
          v-if="landing.highlightsTitle"
          id="duxt-highlights"
          class="text-center text-2xl font-semibold tracking-tight text-balance"
        >
          {{ landing.highlightsTitle }}
        </h2>

        <div
          v-if="landing.highlightGroups?.length"
          class="grid gap-x-8 gap-y-10 md:grid-cols-3"
          :class="{ 'mt-10': landing.highlightsTitle }"
        >
          <div v-for="group in landing.highlightGroups" :key="group.title">
            <component
              :is="landing.highlightsTitle ? 'h3' : 'h2'"
              class="mb-6 text-base font-semibold tracking-tight"
            >
              {{ group.title }}
            </component>
            <ul class="grid gap-x-8 gap-y-6 sm:grid-cols-2 md:grid-cols-1">
              <li
                v-for="item in group.items"
                :key="item.title"
                class="flex items-start gap-3"
              >
                <Icon
                  :name="item.icon ?? 'lucide:check'"
                  class="mt-0.5 size-4.5 shrink-0 text-primary"
                />
                <div>
                  <NuxtLink
                    :to="localeLink(item.to)"
                    :target="item.external ? '_blank' : undefined"
                    :rel="item.external ? 'noopener' : undefined"
                    class="text-sm font-medium underline-offset-4 hover:underline"
                  >
                    {{ item.title }}
                  </NuxtLink>
                  <p
                    v-if="item.description"
                    class="mt-1 text-sm text-muted-foreground text-pretty"
                  >
                    {{ item.description }}
                  </p>
                </div>
              </li>
            </ul>
          </div>
        </div>

        <ul
          v-if="landing.highlights?.length"
          class="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3"
          :class="{
            'mt-10': landing.highlightsTitle || landing.highlightGroups?.length
          }"
        >
          <li
            v-for="item in landing.highlights"
            :key="item.title"
            class="flex items-start gap-3"
          >
            <Icon
              :name="item.icon ?? 'lucide:check'"
              class="mt-0.5 size-4.5 shrink-0 text-primary"
            />
            <div>
              <p class="text-sm font-medium">{{ item.title }}</p>
              <p
                v-if="item.description"
                class="mt-1 text-sm text-muted-foreground text-pretty"
              >
                {{ item.description }}
              </p>
            </div>
          </li>
        </ul>
      </div>
    </section>

    <section
      v-if="landing?.closing"
      class="duxt-flush-footer border-t bg-radial-[ellipse_at_bottom] from-primary/10 to-transparent to-70% px-4 py-12 text-center sm:py-16 lg:px-8"
      aria-labelledby="duxt-closing"
    >
      <h2
        id="duxt-closing"
        class="text-2xl font-semibold tracking-tight text-balance sm:text-3xl"
      >
        {{ landing.closing.title }}
      </h2>
      <DuxtLandingCommand
        v-if="landing.command"
        :command="landing.command"
        class="mt-5"
      />
      <UiButton
        as-child
        size="lg"
        :variant="landing.closing.action.variant ?? 'default'"
        class="mt-6"
      >
        <NuxtLink
          :to="localeLink(actionTarget(landing.closing.action))"
          :target="landing.closing.action.external ? '_blank' : undefined"
          :rel="landing.closing.action.external ? 'noopener' : undefined"
        >
          <Icon
            v-if="landing.closing.action.icon"
            :name="landing.closing.action.icon"
            class="size-4"
          />
          {{ landing.closing.action.label }}
        </NuxtLink>
      </UiButton>
    </section>
  </div>
</template>
