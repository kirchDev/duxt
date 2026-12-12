<script setup lang="ts">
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
  }>(),
  {
    title: 'Documentation',
    description: '',
    site: '',
    version: '',
    section: '',
    logo: '',
    accent: '',
    theme: 'dark'
  }
);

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

// The description ends on a whole word: cut at 140 characters, it used to stop
// in the middle of one.
const summary = computed(() => {
  const text = props.description.trim();
  if (text.length <= 140) return text;
  const cut = text.slice(0, 140);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,.;:]+$/, '')}…`;
});

// A long title, the landing page's headline above all, steps down a size so it
// keeps to three lines beside the description.
const titleSize = computed(() => (props.title.length > 40 ? '64px' : '76px'));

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
    fade: `linear-gradient(to right, rgb(${ground}) 25%, rgba(${ground}, 0.55) 65%, rgba(${ground}, 0.15))`,
    glow: `radial-gradient(circle, rgba(${accent}, ${dark ? 0.38 : 0.2}) 0%, rgba(${accent}, 0) 70%)`,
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
      position: 'relative',
      display: 'flex',
      width: '100%',
      height: '100%',
      overflow: 'hidden',
      background: look.ground,
      color: look.text,
      fontFamily: 'sans-serif'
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
        backgroundImage: look.fade
      }"
    />
    <div
      :style="{
        position: 'absolute',
        left: '-200px',
        top: '-260px',
        width: '640px',
        height: '640px',
        borderRadius: '9999px',
        backgroundImage: look.glow
      }"
    />
    <div
      :style="{
        position: 'absolute',
        left: 0,
        top: 0,
        width: '10px',
        height: '100%',
        background: look.edge
      }"
    />

    <div
      style="
        position: relative;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        width: 100%;
        padding: 72px 90px;
      "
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
            marginLeft: '20px',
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
          :style="{ display: 'flex', fontSize: '26px', color: look.muted }"
        >
          {{ section }}
        </span>
        <div
          :style="{ fontSize: titleSize }"
          style="
            display: flex;
            margin-top: 10px;
            font-weight: 700;
            line-height: 1.05;
            letter-spacing: -1.5px;
          "
        >
          {{ title }}
        </div>
        <div
          v-if="summary"
          :style="{
            display: 'flex',
            marginTop: '24px',
            maxWidth: '900px',
            fontSize: '29px',
            lineHeight: 1.45,
            color: look.muted
          }"
        >
          {{ summary }}
        </div>
      </div>
    </div>
  </div>
</template>
