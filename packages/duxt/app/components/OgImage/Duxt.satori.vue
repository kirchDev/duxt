<script setup lang="ts">
import { duxtOgSummary, duxtOgText, duxtOgWidth } from '@duxt/utils/og-image';
import { foreignDirection } from '@duxt/utils/text-direction';

/**
 * The layer's Open Graph image.
 *
 * Rendered by satori, not a browser, so this is a deliberately small subset of
 * CSS: flexbox, colours, gradients, borders, and nothing that needs layout
 * beyond that. No icon font. The logo is a path from the site root, which
 * nuxt-og-image reads from the public directory and inlines; a source it
 * cannot read is dropped, so the card then shows the site's title instead.
 *
 * It draws the landing page's look: a grid fading to the right, a glow in the
 * brand colour behind the top corner and an edge in it down the side. satori
 * cannot read the theme's CSS variables, so the colour comes in as `accent`
 * (`ogImage.accent` in app.config); without one, grid and glow stay grey.
 *
 * A RIGHT-TO-LEFT card (`dir`) is the same picture mirrored: the edge and the
 * glow on the right, the grid fading to the left. The title and the description
 * keep the direction of their own language, which on an untranslated page is not
 * the card's. satori knows no logical property, so each side is chosen here.
 *
 * The edge of the image cuts off what reaches past the card. An
 * `overflow: hidden` for it would only cost time: satori turns one into a clip
 * path and a mask on every element inside, and resvg draws each of them as a
 * layer of its own. A card inside another template does need it, to end at the
 * box it is in.
 *
 * nuxt-og-image lays the card into a frame that has one as well. A card with
 * `position: fixed` is placed in the image instead, out of the frame's reach.
 * Only the box around the text clips, and text is cheap to clip: without one,
 * resvg smooths a letter that crosses the edge of the image differently. It is
 * `clip`, because `hidden` also takes part in the layout and shrinks a logo
 * wider than the card.
 *
 * The `.satori` in the file name is not decoration: nuxt-og-image reads the
 * renderer out of it and ignores a template that does not name one.
 *
 * A consumer overrides it the ordinary way — its own
 * `app/components/OgImage/Duxt.satori.vue` wins over the layer's, and pages go
 * on asking for `'Duxt'`.
 */
const props = withDefaults(
  defineProps<{
    title?: string;
    description?: string;
    site?: string;
    version?: string;
    /** The section the page sits in, shown above the title. */
    section?: string;
    /** The wordmark for this card's ground, a path from the site root. */
    logo?: string;
    /** The brand colour as `#rrggbb`. */
    accent?: string;
    theme?: 'dark' | 'light';
    /** The direction of the interface the card belongs to. */
    dir?: 'ltr' | 'rtl';
  }>(),
  {
    title: 'Documentation',
    description: '',
    site: '',
    version: '',
    section: '',
    logo: '',
    accent: '',
    theme: 'dark',
    dir: 'ltr'
  }
);

// Whether the card is the whole image, not a part of another template. Nuxt
// renders it as an island for nuxt-og-image, so its parent is then the island
// renderer, with Vue's wrapper of an async component in between.
let parent = getCurrentInstance()?.parent;
if (parent?.type.name === 'AsyncComponentWrapper') parent = parent.parent;
const alone = parent?.type.name === 'IslandRenderer';

const HEX = /^#?([0-9a-f]{6})$/i;

// The accent as `r, g, b`, so it can be laid on at any opacity; a value that
// is not a six-digit hex falls back to neutral grey rather than to no colour.
function channels(value: string, fallback: string): string {
  const hex = HEX.exec(value.trim())?.[1];
  if (!hex) return fallback;
  return [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(', ');
}

// `r, g, b` moved `share` of the way towards white (255) or black (0).
const mix = (rgb: string, towards: number, share: number) =>
  rgb
    .split(', ')
    .map((part) => Math.round(Number(part) + (towards - Number(part)) * share))
    .join(', ');

const summary = computed(() => duxtOgSummary(duxtOgText(props.description)));

// A long title, the landing page's headline above all, steps down a size so it
// keeps to three lines beside the description.
const titleSize = computed(() =>
  duxtOgWidth(props.title) > 40 ? '64px' : '76px'
);

const heading = computed(() => duxtOgText(props.title));
const crumb = computed(() => duxtOgText(props.section));

const rtl = computed(() => props.dir === 'rtl');
const start = computed<'left' | 'right'>(() => (rtl.value ? 'right' : 'left'));

/**
 * How a run of the site's own text is set: in its own direction, on the side
 * the card starts at. Nothing for a Latin text on a left-to-right card.
 *
 * Arabic, Hebrew, Thai and the Indic scripts put marks above and below the
 * line, and Arabic letters join, so a heading in one of them gets the room and
 * loses the negative tracking.
 */
const TALL = /[\u0590-\u0fff]/;
const run = (text: string, large = false) => {
  const foreign = foreignDirection(text, props.dir);

  return {
    ...(foreign || rtl.value
      ? {
          direction: foreign ?? props.dir,
          textAlign: start.value,
          // The text is a flex item, so its own direction moves it as well.
          justifyContent: foreign ? 'flex-end' : 'flex-start'
        }
      : {}),
    ...(large && TALL.test(text)
      ? { lineHeight: 1.3, letterSpacing: '0px' }
      : {})
  };
};

const look = computed(() => {
  const dark = props.theme !== 'light';
  const ground = dark ? '10, 10, 10' : '255, 255, 255';
  const accent = channels(
    props.accent,
    dark ? '161, 161, 170' : '113, 113, 122'
  );
  const branded = HEX.test(props.accent.trim());
  return {
    ground: `rgb(${ground})`,
    text: dark ? '#fafafa' : '#0a0a0a',
    muted: dark ? '#a1a1aa' : '#52525b',
    grid: dark ? 'rgba(255, 255, 255, 0.13)' : 'rgba(0, 0, 0, 0.08)',
    fade: `linear-gradient(to ${rtl.value ? 'left' : 'right'}, rgb(${ground}) 25%, rgba(${ground}, 0.55) 65%, rgba(${ground}, 0.15))`,
    // Centred 120px in and 60px down, in a box that ends where the glow does.
    glow: `radial-gradient(circle 316.8px at ${rtl.value ? 320 : 120}px 60px, rgba(${accent}, ${dark ? 0.38 : 0.2}), rgba(${accent}, 0))`,
    edge: `rgb(${accent})`,
    pillBorder: `rgba(${accent}, 0.45)`,
    pillGround: `rgba(${accent}, 0.12)`,
    // On its own ground the accent is too dark (light) or too faint (dark) as
    // text, so the pill's text mixes it with the title colour.
    pillText: branded
      ? `rgb(${mix(accent, dark ? 255 : 0, 0.3)})`
      : dark
        ? '#d4d4d8'
        : '#3f3f46'
  };
});
</script>

<template>
  <div
    :style="{
      ...(alone
        ? { position: 'fixed', top: 0, left: 0 }
        : { position: 'relative', overflow: 'hidden' }),
      display: 'flex',
      width: '100%',
      height: '100%',
      background: look.ground,
      color: look.text,
      fontFamily: 'sans-serif',
      ...(rtl ? { direction: 'rtl' } : {})
    }"
  >
    <div
      :style="{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        backgroundImage: `linear-gradient(to right, ${look.grid} 1px, transparent 1px), linear-gradient(to bottom, ${look.grid} 1px, transparent 1px)`,
        backgroundSize: '48px 48px'
      }"
    />
    <div
      :style="{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        backgroundImage: look.fade,
        // Every row is the same: one tile of them is worked out and repeated.
        backgroundSize: '100% 48px'
      }"
    />
    <div
      :style="{
        position: 'absolute',
        [start]: 0,
        top: 0,
        width: '440px',
        height: '380px',
        backgroundImage: look.glow
      }"
    />
    <div
      :style="{
        position: 'absolute',
        [start]: 0,
        top: 0,
        width: '10px',
        height: '100%',
        background: look.edge
      }"
    />

    <div
      :style="{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        width: '100%',
        padding: '72px 90px',
        ...(alone ? { overflow: 'clip' } : {})
      }"
    >
      <div style="display: flex; align-items: center">
        <img v-if="logo" :src="logo" height="44" :alt="site" />
        <span v-else style="font-size: 32px; font-weight: 700">
          {{ site }}
        </span>
        <span
          v-if="version"
          :style="{
            display: 'flex',
            [rtl ? 'marginRight' : 'marginLeft']: '20px',
            direction: 'ltr',
            padding: '6px 18px',
            borderRadius: '9999px',
            border: `2px solid ${look.pillBorder}`,
            background: look.pillGround,
            color: look.pillText,
            fontSize: '22px',
            fontWeight: 600
          }"
        >
          {{ version }}
        </span>
      </div>

      <div style="display: flex; flex-direction: column">
        <span
          v-if="section"
          :style="{
            display: 'flex',
            fontSize: '26px',
            color: look.muted,
            ...run(crumb)
          }"
        >
          {{ crumb }}
        </span>
        <div
          :style="{
            display: 'flex',
            marginTop: '10px',
            fontSize: titleSize,
            fontWeight: 700,
            lineHeight: 1.05,
            letterSpacing: '-1.5px',
            ...run(heading, true)
          }"
        >
          {{ heading }}
        </div>
        <div
          v-if="summary"
          :style="{
            display: 'flex',
            marginTop: '24px',
            maxWidth: '900px',
            fontSize: '29px',
            lineHeight: 1.45,
            color: look.muted,
            ...run(summary)
          }"
        >
          {{ summary }}
        </div>
      </div>
    </div>
  </div>
</template>
