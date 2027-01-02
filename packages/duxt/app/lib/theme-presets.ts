import { readableOn } from './theme-color';

/**
 * The catalogue behind `duxt.theme` in `app.config.ts`.
 *
 * The build, the contrast test and the demo's preview all read these values.
 * A name may be added once `tests/contrast.test.ts` passes for it; renaming or
 * removing one is a breaking change.
 */

/** CSS custom properties by name, without the leading `--`. */
export type ThemeTokens = Record<string, string>;

/** One value for the light and one for the dark mode. */
export interface ThemeModes<T> {
  light: T;
  dark: T;
}

export type ThemeBase = 'neutral' | 'zinc' | 'stone' | 'slate' | 'gray';
export type ThemeAccent =
  | 'red'
  | 'rose'
  | 'orange'
  | 'green'
  | 'blue'
  | 'yellow'
  | 'violet';
export type ThemeRadius = 'none' | 'sm' | 'md' | 'lg';
export type ThemeFont = 'system' | 'inter' | 'geist';
export type ThemeCodeFont = 'system' | 'geist-mono' | 'jetbrains-mono';
export type ThemeReadingWidth = 'narrow' | 'normal' | 'wide';
export type ThemeDensity = 'compact' | 'normal' | 'relaxed';
export type ThemeActiveItem = 'bar' | 'background';
export type ThemeCode = 'github' | 'github-default' | 'github-high-contrast';

/** The independent choices of `duxt.theme`. A missing one keeps the default. */
export interface DuxtTheme {
  /** The greys of page, card, text and border. Defaults to `neutral`. */
  base?: ThemeBase;
  /**
   * The brand colour: buttons, links and the focus ring. A name, or your own
   * hex or oklch colour for each mode. None by default.
   */
  accent?: ThemeAccent | ThemeModes<string>;
  /** Corner rounding. Defaults to `md`. */
  radius?: ThemeRadius;
  /** One font for text and headings, or one for each. Defaults to `system`. */
  font?: ThemeFont | { body?: ThemeFont; heading?: ThemeFont };
  /** The monospace family for code, independent of highlighting. */
  codeFont?: ThemeCodeFont;
  /** The colours of highlighted code. Defaults to `github`. */
  code?: ThemeCode;
  /** The article measure. Pages with `fullWidth` keep the available width. */
  readingWidth?: ThemeReadingWidth;
  /** Spacing in navigation, prose, tables and cards. */
  density?: ThemeDensity;
  /** How the sidebar marks the current page. */
  activeItem?: ThemeActiveItem;
}

/** What a missing choice stands for. No accent is a choice of its own. */
export const themeDefaults = {
  base: 'neutral',
  accent: undefined,
  radius: 'md',
  font: 'system',
  code: 'github',
  codeFont: 'system',
  readingWidth: 'normal',
  density: 'normal',
  activeItem: 'bar'
} as const satisfies DuxtTheme;

const LIGHT_BORDER = 'oklch(1 0 0 / 10%)';
const LIGHT_INPUT = 'oklch(1 0 0 / 15%)';

/** The seven greys shadcn builds a base colour from, darkest text first. */
function base(shades: {
  ink: string;
  strong: string;
  surface: ThemeModes<string>;
  muted: ThemeModes<string>;
  border: string;
  ring: ThemeModes<string>;
  paper: string;
}): ThemeModes<ThemeTokens> {
  const { ink, strong, surface, muted, border, ring, paper } = shades;
  const white = 'oklch(1 0 0)';
  return {
    light: {
      background: white,
      foreground: ink,
      card: white,
      'card-foreground': ink,
      popover: white,
      'popover-foreground': ink,
      primary: strong,
      'primary-foreground': paper,
      secondary: surface.light,
      'secondary-foreground': strong,
      muted: surface.light,
      'muted-foreground': muted.light,
      accent: surface.light,
      'accent-foreground': strong,
      border,
      input: border,
      ring: ring.light
    },
    dark: {
      background: ink,
      foreground: paper,
      card: strong,
      'card-foreground': paper,
      popover: strong,
      'popover-foreground': paper,
      primary: border,
      'primary-foreground': strong,
      secondary: surface.dark,
      'secondary-foreground': paper,
      muted: surface.dark,
      'muted-foreground': muted.dark,
      accent: surface.dark,
      'accent-foreground': paper,
      border: LIGHT_BORDER,
      input: LIGHT_INPUT,
      ring: ring.dark
    }
  };
}

/**
 * shadcn's base colours. `--muted-foreground` is moved to the lightness
 * `duxt.css` uses, because shadcn's own values miss AA on `--muted`.
 * `neutral` sets nothing: it is what `duxt.css` holds.
 */
export const themeBases: Record<ThemeBase, ThemeModes<ThemeTokens>> = {
  neutral: { light: {}, dark: {} },
  zinc: base({
    ink: 'oklch(0.141 0.005 285.823)',
    strong: 'oklch(0.21 0.006 285.885)',
    surface: {
      light: 'oklch(0.967 0.001 286.375)',
      dark: 'oklch(0.274 0.006 286.033)'
    },
    muted: {
      light: 'oklch(0.52 0.016 285.938)',
      dark: 'oklch(0.72 0.015 286.067)'
    },
    border: 'oklch(0.92 0.004 286.32)',
    ring: {
      light: 'oklch(0.705 0.015 286.067)',
      dark: 'oklch(0.552 0.016 285.938)'
    },
    paper: 'oklch(0.985 0 0)'
  }),
  stone: base({
    ink: 'oklch(0.147 0.004 49.25)',
    strong: 'oklch(0.216 0.006 56.043)',
    surface: {
      light: 'oklch(0.97 0.001 106.424)',
      dark: 'oklch(0.268 0.007 34.298)'
    },
    muted: {
      light: 'oklch(0.52 0.013 58.071)',
      dark: 'oklch(0.72 0.01 56.259)'
    },
    border: 'oklch(0.923 0.003 48.717)',
    ring: {
      light: 'oklch(0.709 0.01 56.259)',
      dark: 'oklch(0.553 0.013 58.071)'
    },
    paper: 'oklch(0.985 0.001 106.423)'
  }),
  slate: base({
    ink: 'oklch(0.129 0.042 264.695)',
    strong: 'oklch(0.208 0.042 265.755)',
    surface: {
      light: 'oklch(0.968 0.007 247.896)',
      dark: 'oklch(0.279 0.041 260.031)'
    },
    muted: {
      light: 'oklch(0.52 0.046 257.417)',
      dark: 'oklch(0.72 0.04 256.788)'
    },
    border: 'oklch(0.929 0.013 255.508)',
    ring: {
      light: 'oklch(0.704 0.04 256.788)',
      dark: 'oklch(0.551 0.027 264.364)'
    },
    paper: 'oklch(0.984 0.003 247.858)'
  }),
  gray: base({
    ink: 'oklch(0.13 0.028 261.692)',
    strong: 'oklch(0.21 0.034 264.665)',
    surface: {
      light: 'oklch(0.967 0.003 264.542)',
      dark: 'oklch(0.278 0.033 256.848)'
    },
    muted: {
      light: 'oklch(0.52 0.027 264.364)',
      dark: 'oklch(0.72 0.022 261.325)'
    },
    border: 'oklch(0.928 0.006 264.531)',
    ring: {
      light: 'oklch(0.707 0.022 261.325)',
      dark: 'oklch(0.551 0.027 264.364)'
    },
    paper: 'oklch(0.985 0.002 247.839)'
  })
};

/** Brand colours that are readable as text and as a filled button in each mode. */
export const themeAccents: Record<ThemeAccent, ThemeModes<string>> = {
  red: {
    light: 'oklch(0.505 0.213 27.518)',
    dark: 'oklch(0.715 0.18 22.216)'
  },
  rose: {
    light: 'oklch(0.514 0.222 16.935)',
    dark: 'oklch(0.712 0.194 13.428)'
  },
  orange: {
    light: 'oklch(0.553 0.195 38.402)',
    dark: 'oklch(0.75 0.183 55.934)'
  },
  green: {
    light: 'oklch(0.527 0.154 150.069)',
    dark: 'oklch(0.723 0.219 149.579)'
  },
  blue: {
    light: 'oklch(0.546 0.245 262.881)',
    dark: 'oklch(0.707 0.165 254.624)'
  },
  yellow: {
    light: 'oklch(0.554 0.135 66.442)',
    dark: 'oklch(0.852 0.199 91.936)'
  },
  violet: {
    light: 'oklch(0.541 0.281 293.009)',
    dark: 'oklch(0.715 0.175 293.541)'
  }
};

/** `md` sets nothing: it is the `0.625rem` in `duxt.css`. */
export const themeRadii: Record<ThemeRadius, ThemeTokens> = {
  // `--radius-xl` adds a step to `--radius`, which would round `none` again.
  none: { radius: '0rem', 'duxt-radius-step': '0rem' },
  sm: { radius: '0.375rem' },
  md: {},
  lg: { radius: '0.875rem' }
};

/** A two-column reference also reserves space for the example beside the text. */
export const themeReadingWidths: Record<ThemeReadingWidth, ThemeTokens> = {
  narrow: { 'duxt-reading-width': '40rem', 'duxt-example-width': '20rem' },
  normal: {},
  wide: { 'duxt-reading-width': '64rem', 'duxt-example-width': '36rem' }
};

/** Scale only selected gaps and insets. Keep text, icons and controls at their size. */
export const themeDensities: Record<ThemeDensity, ThemeTokens> = {
  compact: { 'duxt-density': '0.75' },
  normal: {},
  relaxed: { 'duxt-density': '1.25' }
};

export const themeActiveItems: Record<ThemeActiveItem, ThemeTokens> = {
  bar: {},
  background: {
    'duxt-active-fill': 'var(--primary)',
    'duxt-active-ink': 'var(--primary-foreground)'
  }
};

/** Tailwind's own default stack, which the layer uses without a font. */
const SYSTEM_FONTS =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', 'Noto Sans', Arial, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji'";

/** `files` are the stylesheets of an npm font package; they hold its `@font-face` rules. */
export const themeFonts: Record<ThemeFont, { stack: string; files: string[] }> =
  {
    system: { stack: SYSTEM_FONTS, files: [] },
    inter: {
      stack: `'Inter Variable', ${SYSTEM_FONTS}`,
      files: [
        '@fontsource-variable/inter/wght.css',
        '@fontsource-variable/inter/wght-italic.css'
      ]
    },
    geist: {
      stack: `'Geist Variable', ${SYSTEM_FONTS}`,
      files: [
        '@fontsource-variable/geist/wght.css',
        '@fontsource-variable/geist/wght-italic.css'
      ]
    }
  };

const SYSTEM_MONO =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
export const themeCodeFonts: Record<
  ThemeCodeFont,
  { stack: string; files: string[] }
> = {
  system: { stack: SYSTEM_MONO, files: [] },
  'geist-mono': {
    stack: `'Geist Mono Variable', ${SYSTEM_MONO}`,
    files: [
      '@fontsource-variable/geist-mono/wght.css',
      '@fontsource-variable/geist-mono/wght-italic.css'
    ]
  },
  'jetbrains-mono': {
    stack: `'JetBrains Mono Variable', ${SYSTEM_MONO}`,
    files: [
      '@fontsource-variable/jetbrains-mono/wght.css',
      '@fontsource-variable/jetbrains-mono/wght-italic.css'
    ]
  }
};

/**
 * A pair of Shiki themes, and the colours the CodeMirror editor takes from
 * them. `github` sets no editor colours: `duxt.css` holds them.
 */
export const themeCodes: Record<
  ThemeCode,
  { shiki: ThemeModes<string>; editor: ThemeModes<ThemeTokens> }
> = {
  github: {
    shiki: { light: 'github-light', dark: 'github-dark' },
    editor: { light: {}, dark: {} }
  },
  'github-default': {
    shiki: { light: 'github-light-default', dark: 'github-dark-default' },
    editor: {
      light: {
        'duxt-cm-key': '#116329',
        'duxt-cm-string': '#0a3069',
        'duxt-cm-value': '#0550ae',
        'duxt-cm-keyword': '#cf222e',
        'duxt-cm-comment': '#59636e'
      },
      dark: {
        'duxt-cm-key': '#7ee787',
        'duxt-cm-string': '#a5d6ff',
        'duxt-cm-value': '#79c0ff',
        'duxt-cm-keyword': '#ff7b72',
        'duxt-cm-comment': '#9198a1'
      }
    }
  },
  'github-high-contrast': {
    shiki: {
      light: 'github-light-high-contrast',
      dark: 'github-dark-high-contrast'
    },
    editor: {
      light: {
        'duxt-cm-key': '#024c1a',
        'duxt-cm-string': '#032563',
        'duxt-cm-value': '#023b95',
        'duxt-cm-keyword': '#a0111f',
        'duxt-cm-comment': '#59636e'
      },
      dark: {
        'duxt-cm-key': '#72f088',
        'duxt-cm-string': '#addcff',
        'duxt-cm-value': '#91cbff',
        'duxt-cm-keyword': '#ff9492',
        'duxt-cm-comment': '#9198a1'
      }
    }
  }
};

/** The fonts of text and headings, each the default unless chosen. */
export function themeFontPair(font: DuxtTheme['font']) {
  const { body = themeDefaults.font, heading = themeDefaults.font } =
    typeof font === 'object' ? font : { body: font, heading: font };
  return { body, heading };
}

function fontTokens(font: DuxtTheme['font']): ThemeTokens {
  const { body, heading } = themeFontPair(font);
  if (body === 'system' && heading === 'system') return {};
  return {
    ...(body === 'system' ? {} : { 'font-sans': themeFonts[body].stack }),
    'font-heading':
      heading === body ? 'var(--font-sans)' : themeFonts[heading].stack,
    // Headings outside prose read this one, so that a site without
    // `theme.font` keeps their font whatever it set `--font-heading` to.
    'duxt-heading-font': 'var(--font-heading)'
  };
}

/** Every token a selection sets, by mode. Expects a valid selection. */
export function themeTokens(theme: DuxtTheme): ThemeModes<ThemeTokens> {
  const { accent = themeDefaults.accent, codeFont = themeDefaults.codeFont } =
    theme;
  const colors = typeof accent === 'string' ? themeAccents[accent] : accent;
  const mode = (name: 'light' | 'dark'): ThemeTokens => ({
    ...themeBases[theme.base ?? themeDefaults.base][name],
    ...(colors
      ? {
          primary: colors[name],
          'primary-foreground': readableOn(colors[name]),
          ring: colors[name],
          // At the default 12% the highlighted column of a comparison would
          // vanish on a dark page (`Comparison.vue`).
          ...(name === 'dark' ? { 'duxt-comparison-fill': '20%' } : {})
        }
      : {}),
    ...themeRadii[theme.radius ?? themeDefaults.radius],
    ...themeReadingWidths[theme.readingWidth ?? themeDefaults.readingWidth],
    ...themeDensities[theme.density ?? themeDefaults.density],
    ...themeActiveItems[theme.activeItem ?? themeDefaults.activeItem],
    ...fontTokens(theme.font),
    ...(codeFont === 'system'
      ? {}
      : { 'font-mono': themeCodeFonts[codeFont].stack }),
    ...themeCodes[theme.code ?? themeDefaults.code].editor[name]
  });
  return { light: mode('light'), dark: mode('dark') };
}
