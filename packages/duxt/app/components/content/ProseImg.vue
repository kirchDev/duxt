<script setup lang="ts">
/**
 * An image in a page: theme-aware, responsive, and zoomable.
 *
 * TWO VARIANTS. A screenshot of a dark editor on a white page — or the reverse
 * — is the most common ugly thing in documentation, and CSS cannot fix it
 * because the pixels are wrong, not the frame. So a page may name a second
 * file:
 *
 *     ![The sidebar](/shots/sidebar.png){dark="/shots/sidebar-dark.png"}
 *
 * Named explicitly rather than guessed by convention. Deriving `-dark.png` from
 * the light path would 404 on every image that has no dark twin, and a broken
 * image is worse than a mismatched one. Both are rendered and CSS picks: a
 * `<picture>` with `prefers-color-scheme` would ignore the site's own toggle,
 * which is a class on `<html>` and not a media query.
 *
 * TWO REQUESTS, NOT ONE FILE. The page and the dialog ask for different widths
 * — `prose-image.ts` holds both policies and the reasoning. Until they existed
 * `NuxtImg` emitted a bare `src` with no `srcset`, so a 2400px screenshot was
 * downloaded whole onto a phone to be drawn into a 48rem column, and the dialog
 * showing it at full resolution was an accident of there being only one file.
 * A page overrides the in-page policy with `sizes`; the dialog keeps its own,
 * because a policy describing the prose column cannot describe a dialog.
 *
 * ZOOM, AND SOMETHING THAT SAYS SO. A screenshot scaled to a 48rem column is
 * often unreadable, and the browser's own zoom is not the answer when the image
 * is 2400px wide. Clicking opens it larger; Escape and a click outside close
 * it, both from the Dialog primitive rather than hand-rolled.
 *
 * The only affordance used to be `cursor-zoom-in`, which does not exist on a
 * touch device and is invisible in a screenshot of the page. The indicator is
 * therefore PERSISTENT rather than shown on hover: hover is the half of the
 * problem that already worked. It is decorative — `aria-hidden`, inside the one
 * button, never a second control — because a screen reader is told what the
 * button does by its label, and two focus stops for one image is worse than
 * none.
 *
 * ITS SURFACE IS OPAQUE, AND THAT IS THE WHOLE REASON. The chip used to be
 * `bg-background/75`, which let arbitrary image pixels through behind the
 * glyph — and a contrast ratio against an unknown photograph is not a ratio at
 * all. Opaque, the pair is `--muted-foreground` on `--background`, which
 * `tests/contrast.test.ts` already measures; the border is what separates the
 * chip itself from whatever it sits on. `check:a11y` cannot judge either
 * (jsdom has no computed colour), so the guarantee has to come from the
 * palette rather than from the rendered page.
 *
 * `zoom="false"` has to leave an image looking inert: no indicator, no ring,
 * no cursor, and no dialog to tab into.
 *
 * THE VIEWER is `DuxtMediaViewer`, the lightbox a mermaid diagram opens into
 * too. What stays here is what only an image has: the dark twin, the
 * backdrop, and the original file swapped in once a reader zooms.
 */
const props = withDefaults(
  defineProps<{
    src?: string;
    alt?: string;
    width?: string | number;
    height?: string | number;
    /** A second file for dark mode. */
    dark?: string;
    /** `false` turns the zoom off for a decorative image. */
    zoom?: boolean | string;
    /**
     * The in-page policy, in `@nuxt/image`'s own `sizes` syntax — `sm:50vw
     * md:400px`. For the image that is NOT as wide as the prose column: a logo,
     * a badge, a diagram set in a margin.
     */
    sizes?: string;
    /**
     * A CSS colour behind the image — for a transparent vector or PNG whose
     * ink disappears on the site's own background. Any colour value works,
     * `var(--card)` included.
     */
    background?: string;
    /** The same under the dark theme; falls back to `background`. */
    darkBackground?: string;
  }>(),
  {
    /**
     * ZOOM IS ON UNLESS A PAGE TURNS IT OFF, AND SAYING SO IS NOT OPTIONAL.
     *
     * Vue casts an ABSENT prop whose declared type includes `Boolean` to
     * `false` rather than to `undefined`. `zoom?: boolean | string` compiles to
     * `type: [Boolean, String]`, so every image that did not write `zoom="true"`
     * arrived here with `zoom === false` — and the zoom, the indicator, the
     * focus ring and the dialog were all switched off on every image in the
     * site. It survived from the day the component was written because nothing
     * in the repository rendered one: every `![…]` in the reference sits inside
     * a code block. `apps/www/demo/docs/3.images.md` and `check:images` are the two
     * halves of making sure it cannot again.
     *
     * A default is what suppresses the cast — `isAbsent && !hasDefault` is the
     * condition on it — so this line is load-bearing, not documentation.
     */
    zoom: true
  }
);

const { t } = useI18n();

const open = ref(false);

/** Inside `::comparison` an image is a product's logo, set in its line. */
const logo = inject(duxtLogoImagesKey, false);

const zoomAllowed = computed(
  () =>
    !logo &&
    Boolean(props.src) &&
    props.zoom !== false &&
    props.zoom !== 'false'
);

const pageSizes = computed(() => proseImageSizes(props.sizes));

/**
 * The light file and its dark twin, each carrying whether a provider may touch
 * it.
 *
 * A list rather than four near-identical blocks in the template, and it is the
 * same list in the page and in the dialog — the two differ only in their sizing
 * policy and their classes, which is the point.
 */
type Variant = { src: string; theme: string; plain: boolean };

const variants = computed<Variant[]>(() => {
  const list: Variant[] = [];

  if (props.src) {
    list.push({
      src: props.src,
      // Hidden under the dark theme only when there is something to swap to.
      theme: props.dark ? 'block dark:hidden' : '',
      plain: proseImagePassThrough(props.src)
    });
  }

  if (props.dark) {
    list.push({
      src: props.dark,
      theme: 'hidden dark:block',
      plain: proseImagePassThrough(props.dark)
    });
  }

  return list;
});

/**
 * What a screen reader hears on the button.
 *
 * Two keys rather than one with an empty interpolation: a decorative image
 * carries no alt text, and "Enlarge image: " read aloud is worse than
 * "Enlarge image".
 */
const label = computed(() =>
  props.alt
    ? t('duxt.page.image.zoomNamed', { alt: props.alt })
    : t('duxt.page.image.zoom')
);

/**
 * COLOURS, NOT CLASSES. A page cannot pass Tailwind classes to an image: the
 * layer's stylesheet is compiled from `app/` alone, never from Markdown, so a
 * `dark:bg-…` written in a page would be a class no CSS exists for — silently.
 * The values travel as custom properties instead, and the one class that reads
 * them lives here, where Tailwind sees it.
 *
 * Applied to the image in the page AND in the viewer: a transparent diagram is
 * just as unreadable on the viewer's dark surface.
 */
const backdrop = computed(() => {
  if (!props.background && !props.darkBackground) return undefined;

  return {
    class: 'bg-(--duxt-img-bg) dark:bg-(--duxt-img-bg-dark)',
    style: {
      '--duxt-img-bg': props.background ?? 'transparent',
      '--duxt-img-bg-dark': props.darkBackground ?? props.background
    }
  };
});

/** The dialog is named by the image, and by what it is only when the image is unnamed. */
const title = computed(() => props.alt || t('duxt.page.image.zoom'));

const colorMode = useColorMode();

/** The file the reader is looking at — the dark twin only under the dark theme. */
const original = computed(() =>
  props.dark && colorMode.value === 'dark' ? props.dark : props.src
);

const image = useImage();

/**
 * The picture's sources: the dialog's `srcset` while it fits, the ORIGINAL
 * once it is zoomed.
 *
 * A `srcset` candidate is picked for the fitted width, so at 200% it is a
 * blurred enlargement of a screen-sized file. The original is fetched only
 * when a reader zooms. It is the same `<img>` either way, on purpose: changing
 * the sources of one element keeps the current picture on screen until the
 * new file has loaded, where swapping elements would flash an empty box.
 */
function viewerSources(variant: Variant, zoomed: boolean) {
  if (variant.plain || zoomed) return { src: variant.src };

  const sources = image.getSizes(variant.src, {
    sizes: PROSE_IMAGE_ZOOM_SIZES
  });

  return { src: sources.src, srcset: sources.srcset, sizes: sources.sizes };
}

const viewerImage =
  'h-auto max-h-full w-auto max-w-[min(100%,80rem)] object-contain';

const frame = useTemplateRef<HTMLElement>('frame');
const compact = ref(false);
const eligibility = ref<'pending' | 'eligible' | 'ineligible'>('pending');
const zoomable = computed(
  () => zoomAllowed.value && eligibility.value === 'eligible'
);
const openedOriginal = ref<string>();

// Keep the viewer, and the button it returns focus to, while a new candidate
// of the opened original is measured.
const viewerAvailable = computed(
  () =>
    zoomable.value ||
    (zoomAllowed.value &&
      eligibility.value === 'pending' &&
      openedOriginal.value === original.value)
);

function openViewer(event: MouseEvent) {
  // Safari does not focus a clicked button, and the viewer returns focus to it.
  (event.currentTarget as HTMLElement).focus({ preventScroll: true });
  openedOriginal.value = original.value;
  open.value = true;
}

type OriginalSample = {
  url: string;
  ready: boolean;
  original?: { width: number; height: number };
};
const samples = new WeakMap<HTMLImageElement, OriginalSample>();
let observer: ResizeObserver | undefined;

function measure() {
  const picture = Array.from(frame.value?.querySelectorAll('img') ?? []).find(
    (img) => img.getClientRects().length > 0
  );
  const box = picture?.getBoundingClientRect();
  compact.value = Boolean(box && (box.width <= 64 || box.height <= 64));

  if (
    !zoomAllowed.value ||
    !picture ||
    !box?.width ||
    !box.height ||
    (picture.complete && !picture.naturalWidth)
  ) {
    eligibility.value = 'ineligible';
    return;
  }

  if (!picture.complete) {
    eligibility.value = 'pending';
    return;
  }

  const existing = samples.get(picture);
  if (existing?.url === picture.currentSrc) {
    const size = existing.original;
    if (!existing.ready) {
      eligibility.value = 'pending';
      return;
    }
    const canEnlarge =
      !size || size.width / box.width >= 1.1 || size.height / box.height >= 1.1;
    eligibility.value = canEnlarge ? 'eligible' : 'ineligible';
    return;
  }

  eligibility.value = 'pending';
  const sample: OriginalSample = {
    url: picture.currentSrc,
    ready: false
  };
  samples.set(picture, sample);
  void proseImageOriginalSize(picture, original.value).then((size) => {
    sample.original = size;
    sample.ready = true;
    measure();
  });
}

function observeImages() {
  observer?.disconnect();
  frame.value?.querySelectorAll('img').forEach((img) => observer?.observe(img));
  measure();
}

onMounted(() => {
  observer = new ResizeObserver(measure);
  observeImages();
});
onBeforeUnmount(() => observer?.disconnect());
watch(variants, observeImages, { flush: 'post' });
watch([original, zoomAllowed], measure, { flush: 'post' });
watch(viewerAvailable, (enabled) => {
  if (enabled) return;
  open.value = false;
  openedOriginal.value = undefined;
});

/**
 * THE DIALOG'S FILES HAVE TO EXIST BEFORE ANYONE OPENS IT.
 *
 * A static build learns which image variants to generate from the ones it
 * rendered: `NuxtImg` appends every URL it emits to an `x-nitro-prerender`
 * header, and Nitro's crawler prerenders what that header names. The dialog is
 * not rendered until it opens, so on a generated site its variants were never
 * requested, never written, and the first click found a 404.
 *
 * Asking for the sizes here registers them without rendering anything —
 * `getSizes` runs each URL through the provider, and the provider is what
 * appends the header. The browser downloads none of it: no markup carries these
 * URLs until the dialog mounts.
 *
 * `prose-image.ts` decides WHICH images are on the list — an image with no
 * dialog to open must not have a set of dialog-sized files written for it.
 *
 * Prerender only. On a server that transforms on demand there is nothing to
 * generate ahead of time, and on the client this would be a wasted pass over
 * every image on the page.
 */
if (import.meta.server && import.meta.prerender) {
  const image = useImage();

  for (const src of proseImageZoomPrerenderSources(
    zoomAllowed.value,
    variants.value.map((variant) => variant.src)
  )) {
    image.getSizes(src, { sizes: PROSE_IMAGE_ZOOM_SIZES });
  }
}
</script>

<template>
  <span v-if="logo" class="me-1.5 inline-flex align-middle">
    <img
      v-for="variant in variants"
      :key="variant.theme"
      :src="variant.src"
      :alt="alt ?? ''"
      class="m-0 h-5 w-auto max-w-24 object-contain"
      :class="variant.theme"
    />
  </span>
  <span v-else class="my-6 block">
    <span
      class="relative block w-fit max-w-full"
      :class="{ 'pb-8': compact && viewerAvailable }"
    >
      <span
        ref="frame"
        class="block border"
        :class="compact ? 'rounded-sm' : 'rounded-lg'"
        @load.capture="measure"
        @error.capture="measure"
      >
        <template v-for="variant in variants" :key="variant.theme">
          <img
            v-if="variant.plain"
            :key="variant.src"
            :src="variant.src"
            :alt="alt"
            :width="width"
            :height="height"
            loading="lazy"
            class="m-0 h-auto max-w-full rounded-[inherit]"
            :class="[variant.theme, backdrop?.class]"
            :style="backdrop?.style"
          />
          <NuxtImg
            v-else
            :key="variant.src"
            :src="variant.src"
            :alt="alt"
            :width="width"
            :height="height"
            :sizes="pageSizes"
            loading="lazy"
            class="m-0 h-auto max-w-full rounded-[inherit]"
            :class="[variant.theme, backdrop?.class]"
            :style="backdrop?.style"
          />
        </template>
      </span>
      <button
        v-if="viewerAvailable"
        type="button"
        class="group ring-offset-background absolute inset-0 cursor-zoom-in rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
        :aria-label="label"
        @click="openViewer"
      >
        <span
          aria-hidden="true"
          class="absolute flex size-7 items-center justify-center rounded-md border bg-background text-muted-foreground shadow-sm transition-colors group-hover:text-foreground"
          :class="
            compact ? 'end-0 bottom-0' : 'pointer-events-none end-2 top-2'
          "
        >
          <Icon name="lucide:zoom-in" class="size-4" />
        </span>
      </button>
    </span>

    <DuxtMediaViewer
      v-if="viewerAvailable"
      v-model:open="open"
      :title="title"
      :described="Boolean(alt)"
      :original="original"
    >
      <template #default="{ media, zoomed }">
        <img
          v-for="variant in variants"
          :key="variant.theme"
          v-bind="{ ...media, ...viewerSources(variant, zoomed) }"
          :alt="alt"
          :class="[viewerImage, variant.theme, backdrop?.class]"
          :style="backdrop?.style"
        />
      </template>
    </DuxtMediaViewer>
  </span>
</template>
