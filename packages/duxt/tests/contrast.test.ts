import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type {
  DuxtTheme,
  ThemeAccent,
  ThemeBase,
  ThemeTokens
} from '../app/lib/theme-presets';
import {
  themeAccents,
  themeBases,
  themeTokens
} from '../app/lib/theme-presets';

/**
 * The palette's contrast, measured rather than eyeballed.
 *
 * The accessibility check in `scripts/check-a11y.ts` cannot answer this: it
 * parses the built pages with jsdom, which has no layout engine and no
 * computed colour, so axe reports `color-contrast` as skipped. That leaves the
 * one accessibility rule this theme actually broke — shadcn's default
 * `--muted-foreground` gives 4.34:1 on `--muted`, and that token carries the
 * page descriptions, the table of contents and the breadcrumb — with nothing
 * enforcing it.
 *
 * So it is enforced here instead, over the tokens themselves. That is narrower
 * than a browser check (it says nothing about a colour composed at runtime, or
 * about text over an image) and it is the half that regresses: the risk is
 * somebody adjusting a token, not somebody inventing a new colour.
 *
 * Read out of `duxt.css` rather than restated, or the test would pass while
 * describing a palette the site no longer has. The presets of `duxt.theme` are
 * read from the data the build writes, laid over those tokens, and every base
 * colour is measured with every accent. Code colours: `code-contrast.test.ts`.
 */
const css = readFileSync(
  fileURLToPath(new URL('../app/assets/css/duxt.css', import.meta.url)),
  'utf8'
);

type Palette = Record<string, [number, number, number]>;

/** The opaque oklch colours among some tokens; a translucent one is no surface. */
function opaque(tokens: ThemeTokens): Palette {
  return Object.fromEntries(
    Object.entries(tokens).flatMap(([name, value]) => {
      const color = /^oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)$/.exec(value);
      return color
        ? [[name, [Number(color[1]), Number(color[2]), Number(color[3])]]]
        : [];
    })
  );
}

/** The tokens of one block — `:root` for light, `.dark` for dark. */
function palette(selector: string): Palette {
  const block = new RegExp(`${selector}\\s*\\{([\\s\\S]*?)\\n\\s*\\}`).exec(
    css
  );
  if (!block) throw new Error(`no ${selector} block in duxt.css`);

  // A token a preset can set names that one first: `var(--duxt-preset-…, oklch(…))`.
  return opaque(
    Object.fromEntries(
      [
        ...block[1]!.matchAll(
          /--([\w-]+):\s*(?:var\(\s*--duxt-preset-\1,\s*)?(oklch\([^)]*\))/g
        )
      ].map(([, name, value]) => [name!, value!])
    )
  );
}

/** oklch → linear sRGB, the one conversion this file needs. */
function linear([L, C, H]: [number, number, number]) {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);

  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;

  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  ] as const;
}

/** The contrast of two linear sRGB colours. */
function ratio(foreground: readonly number[], background: readonly number[]) {
  const luminance = (colour: readonly number[]) =>
    0.2126 * colour[0]! + 0.7152 * colour[1]! + 0.0722 * colour[2]!;

  const a = luminance(foreground);
  const b = luminance(background);
  const [high, low] = a > b ? [a, b] : [b, a];

  return (high + 0.05) / (low + 0.05);
}

const contrast = (
  foreground: [number, number, number],
  background: [number, number, number]
) => ratio(linear(foreground), linear(background));

/** oklch → the sRGB values a browser blends a translucent colour in. */
const gamma = (colour: [number, number, number]) =>
  linear(colour).map((value) => {
    const inside = Math.min(1, Math.max(0, value));
    return inside <= 0.0031308
      ? inside * 12.92
      : 1.055 * inside ** (1 / 2.4) - 0.055;
  });

const ungamma = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

/** `color-mix(in oklab, from, to share)`. */
function mix(
  from: [number, number, number],
  to: [number, number, number],
  share: number
): [number, number, number] {
  const lab = ([l, c, h]: [number, number, number]) => [
    l,
    c * Math.cos((h * Math.PI) / 180),
    c * Math.sin((h * Math.PI) / 180)
  ];
  const [l, a, b] = lab(from).map(
    (value, at) => value * (1 - share) + lab(to)[at]! * share
  ) as [number, number, number];
  return [l, Math.hypot(a, b), (Math.atan2(b, a) * 180) / Math.PI];
}

/**
 * Foreground over background, as the theme actually pairs them.
 *
 * `--muted-foreground` appears three times because that is the point: it is
 * legible on the page and was not on the surfaces it is used on — a hovered
 * sidebar link, a badge, the mobile sheet.
 */
const PAIRS: [string, string][] = [
  ['foreground', 'background'],
  ['foreground', 'card'],
  ['muted-foreground', 'background'],
  // A section title of `::comparison` in a `::preview`.
  ['muted-foreground', 'card'],
  ['muted-foreground', 'muted'],
  ['muted-foreground', 'accent'],
  ['card-foreground', 'card'],
  ['popover-foreground', 'popover'],
  ['primary-foreground', 'primary'],
  ['secondary-foreground', 'secondary'],
  ['accent-foreground', 'accent'],
  ['destructive-foreground', 'destructive'],
  ['success-foreground', 'success'],
  ['warning-foreground', 'warning'],
  ['info-foreground', 'info'],
  // Badges tint their surface and set the colour itself as TEXT, which is a use
  // these two did not have while every variant was a fill with a paired
  // foreground. `--success`, `--warning` and `--info` are deliberately absent:
  // they do not clear AA as text on the page, which is why the success badge
  // stays filled.
  ['primary', 'background'],
  ['primary', 'card'],
  ['destructive', 'background'],
  ['destructive', 'card']
];

const source = (path: string) =>
  readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

/** The classes of one class string that apply in a mode: `''` or `'dark:'`. */
function classes(list: string, variant: '' | 'dark:') {
  const split = list.split(/\s+/);
  const own = variant
    ? split
        .filter((name) => name.startsWith(variant))
        .map((name) => name.slice(variant.length))
    : [];
  return [...own, ...split.filter((name) => !name.includes(':'))];
}

const TONE =
  /^(?:bg-([\w-]+)\/(\d+)|text-\[color-mix\(in_oklab,var\(--([\w-]+)\),var\(--foreground\)_(\d+)%\)\])$/;

/**
 * The tint and the share of the text colour in each mark of `::comparison`, as
 * a mode draws it: what `dark:` sets wins there, the rest is shared.
 */
const marks = (variant: '' | 'dark:') =>
  [
    ...source('../app/components/DuxtComparisonAnswer.vue').matchAll(
      /^[ \t]*(\w+):\s*\{\s*icon:\s*'[^']*',\s*tone:\s*'([^']*)'/gm
    )
  ].map(([, answer, tone]) => {
    let discToken: string | undefined;
    let iconToken: string | undefined;
    let tint: number | undefined;
    let text: number | undefined;
    for (const name of classes(tone!, variant)) {
      const [, fill, fillShare, ink, inkShare] = TONE.exec(name) ?? [];
      if (fill && tint === undefined) {
        discToken = fill;
        tint = Number(fillShare) / 100;
      }
      if (ink && text === undefined) {
        iconToken = ink;
        text = Number(inkShare) / 100;
      }
    }
    return {
      answer: answer!,
      discToken: discToken!,
      iconToken: iconToken!,
      tint: tint!,
      text: text!
    };
  });

/**
 * How much of the primary colour fills the highlighted column in a mode: the
 * class's own share, or the one an accent sets in the token the class names.
 */
const highlightFill = (variant: '' | 'dark:', tokens: ThemeTokens = {}) => {
  const frame = /const frame\s*=\s*'([^']*)'/.exec(
    source('../app/components/content/Comparison.vue')
  )?.[1];
  const fill = classes(frame ?? '', variant)
    .map((name) => /^bg-primary\/(?:(\d+)|\(--([\w-]+),(\d+)%\))$/.exec(name))
    .find(Boolean);
  const set = fill?.[2] ? tokens[fill[2]] : undefined;
  return (
    Number(set ? /^(\d+)%$/.exec(set)?.[1] : (fill?.[1] ?? fill?.[3])) / 100
  );
};

/** A translucent colour over an opaque one. */
const over = (front: number[], back: number[], alpha: number) =>
  front.map((value, at) => value * alpha + back[at]! * (1 - alpha));

describe.each([
  ['light', ''],
  ['dark', 'dark:']
] as const)('the comparison table in %s', (_name, variant) => {
  it('finds the highlight', () => {
    expect(highlightFill(variant)).toBeGreaterThan(0);
  });

  it('finds the four marks', () => {
    const found = marks(variant);
    expect(found.map((mark) => [mark.answer, mark.discToken])).toEqual([
      ['yes', 'success'],
      ['no', 'destructive'],
      ['partly', 'warning'],
      ['unknown', 'muted-foreground']
    ]);
    for (const mark of found) {
      expect(mark.tint).toBeGreaterThan(0);
      expect(mark.text).toBeGreaterThan(0);
    }
  });
});

/** WCAG AA for body text. */
const AA = 4.5;

/** Every base colour, alone and with every accent. */
const COMBINATIONS = Object.keys(themeBases).flatMap((base) =>
  [undefined, ...Object.keys(themeAccents)].map((accent) => ({
    label: accent ? `${base} with ${accent}` : base,
    theme: {
      base: base as ThemeBase,
      accent: accent as ThemeAccent | undefined
    } satisfies DuxtTheme
  }))
);

describe.each(
  COMBINATIONS.flatMap(
    (combination) =>
      [
        { ...combination, name: 'light', selector: ':root', variant: '' },
        { ...combination, name: 'dark', selector: '\\.dark', variant: 'dark:' }
      ] as const
  )
)('$label: $name palette', ({ name, selector, variant, theme }) => {
  const light = palette(':root');
  const preset = themeTokens(theme)[name];
  const tokens = { ...light, ...palette(selector), ...opaque(preset) };
  const HIGHLIGHT = highlightFill(variant, preset);
  const MARKS = marks(variant);

  /** The page or the card of a `::preview`, plain and highlighted. */
  const SURFACES = ['background', 'card'].flatMap((surface) =>
    [0, HIGHLIGHT].map((highlight) => ({ surface, highlight }))
  );

  it.each(PAIRS)('%s on %s reaches AA', (foreground, background) => {
    const front = tokens[foreground];
    const back = tokens[background];

    expect(front, `--${foreground} missing`).toBeDefined();
    expect(back, `--${background} missing`).toBeDefined();

    expect(contrast(front!, back!)).toBeGreaterThanOrEqual(AA);
  });

  const highlighted = (surface: string, highlight: number) =>
    over(gamma(tokens.primary!), gamma(tokens[surface]!), highlight);

  it.each(
    ['primary', 'foreground'].flatMap((token) =>
      SURFACES.map((surface) => ({ token, ...surface }))
    )
  )(
    '$token text is readable on $surface, highlighted by $highlight',
    ({ token, surface, highlight }) => {
      expect(
        ratio(
          gamma(tokens[token]!).map(ungamma),
          highlighted(surface, highlight).map(ungamma)
        )
      ).toBeGreaterThanOrEqual(AA);
    }
  );

  // The marks of `::comparison` mix their colours in the component, so they are
  // read from there. An icon needs 3:1 (WCAG 1.4.11); its shape is the answer.
  it.each(
    MARKS.flatMap((mark) =>
      SURFACES.map((surface) => ({ ...mark, ...surface }))
    )
  )(
    'the $discToken mark is readable on $surface, highlighted by $highlight',
    (mark) => {
      const disc = over(
        gamma(tokens[mark.discToken]!),
        highlighted(mark.surface, mark.highlight),
        mark.tint
      );
      const icon = gamma(
        mix(tokens[mark.iconToken]!, tokens.foreground!, mark.text)
      );

      expect(
        ratio(icon.map(ungamma), disc.map(ungamma))
      ).toBeGreaterThanOrEqual(3);
    }
  );

  // On a dark page a faint tint vanishes, so the discs and the highlighted
  // column carry floors of their own there. Light mode reads at a glance
  // without them, and its colours stay as they are.
  it.runIf(name === 'dark').each(['background', 'card'])(
    'the highlighted column stands out from %s',
    (surface) => {
      expect(
        ratio(
          highlighted(surface, HIGHLIGHT).map(ungamma),
          gamma(tokens[surface]!).map(ungamma)
        )
      ).toBeGreaterThanOrEqual(1.25);
    }
  );

  it
    .runIf(name === 'dark')
    .each(
      MARKS.filter((mark) => mark.answer !== 'unknown').flatMap((mark) =>
        SURFACES.map((surface) => ({ ...mark, ...surface }))
      )
    )(
    'the $discToken disc stands out from $surface, highlighted by $highlight',
    (mark) => {
      const cell = highlighted(mark.surface, mark.highlight);
      const disc = over(gamma(tokens[mark.discToken]!), cell, mark.tint);

      expect(
        ratio(disc.map(ungamma), cell.map(ungamma))
      ).toBeGreaterThanOrEqual(1.5);
    }
  );
});
