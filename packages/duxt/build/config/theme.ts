import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { inspect } from 'node:util';
import type { Nuxt } from '@nuxt/schema';
import type {
  DuxtTheme,
  ThemeModes,
  ThemeTokens
} from '../../app/lib/theme-presets';
import {
  themeAccents,
  themeBases,
  themeCodes,
  themeFontPair,
  themeFonts,
  themeRadii,
  themeTokens
} from '../../app/lib/theme-presets';
import { parseThemeColor, themeContrast } from '../../app/lib/theme-color';

const require_ = createRequire(import.meta.url);

const MODES = ['light', 'dark'] as const;

/** WCAG AA for body text. */
const AA = 4.5;

/** Where the accent is text, or has text on it. */
const ACCENT_PAIRS = [
  ['primary', 'background'],
  ['primary', 'card'],
  ['primary-foreground', 'primary']
] as const;

/** `duxt.css` holds these, so `themeBases.neutral` does not repeat them. */
const NEUTRAL_SURFACES: ThemeModes<ThemeTokens> = {
  light: { background: 'oklch(1 0 0)', card: 'oklch(1 0 0)' },
  dark: { background: 'oklch(0.145 0 0)', card: 'oklch(0.205 0 0)' }
};

/**
 * Tokens `duxt.css` does not declare, so nothing there can beat them. It reads
 * every other one as `--duxt-preset-<name>`.
 */
const DIRECT_TOKENS = new Set([
  'duxt-comparison-fill',
  'duxt-heading-font',
  'duxt-radius-step',
  'font-heading',
  'font-sans'
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function refuse(key: string, value: unknown, allowed: string): never {
  throw new Error(
    `duxt: ${key} has the invalid value ` +
      `${inspect(value, { depth: 1, breakLength: Infinity })}. ${allowed}`
  );
}

const oneOf = (names: object) =>
  `Use one of: ${Object.keys(names).join(', ')}.`;

function assertName(key: string, value: unknown, names: object) {
  if (value === undefined) return;
  if (typeof value !== 'string' || !Object.hasOwn(names, value))
    refuse(key, value, oneOf(names));
}

function assertKeys(key: string, value: object, known: readonly string[]) {
  for (const [name, entry] of Object.entries(value))
    if (!known.includes(name))
      refuse(
        `${key}.${name}`,
        entry,
        `${key} has the keys ${known.join(', ')}.`
      );
}

/**
 * The selection a site wrote under `duxt.theme`, checked.
 *
 * Everything unknown fails the build: a misspelt name would otherwise look
 * like a preset that does nothing.
 */
export function resolveTheme(input: unknown): DuxtTheme {
  if (input === undefined) return {};
  if (!isRecord(input))
    refuse('duxt.theme', input, 'Use an object such as { base: "zinc" }.');
  assertKeys('duxt.theme', input, ['base', 'accent', 'radius', 'font', 'code']);

  assertName('duxt.theme.base', input.base, themeBases);
  assertName('duxt.theme.radius', input.radius, themeRadii);
  assertName('duxt.theme.code', input.code, themeCodes);

  const { accent, font } = input;
  if (isRecord(accent)) {
    assertKeys('duxt.theme.accent', accent, MODES);
    for (const mode of MODES)
      if (!parseThemeColor(accent[mode]))
        refuse(
          `duxt.theme.accent.${mode}`,
          accent[mode],
          'Use an opaque colour such as "#4f46e5" or "oklch(0.55 0.2 265)". ' +
            'A custom accent needs both light and dark.'
        );
  } else if (accent !== undefined) {
    if (typeof accent !== 'string' || !Object.hasOwn(themeAccents, accent))
      refuse(
        'duxt.theme.accent',
        accent,
        `${oneOf(themeAccents)} Or give your own colour as { light, dark }.`
      );
  }

  if (isRecord(font)) {
    assertKeys('duxt.theme.font', font, ['body', 'heading']);
    assertName('duxt.theme.font.body', font.body, themeFonts);
    assertName('duxt.theme.font.heading', font.heading, themeFonts);
  } else assertName('duxt.theme.font', font, themeFonts);

  return input as DuxtTheme;
}

/** One line per pair a custom accent leaves below AA. Named accents all pass. */
export function accentWarnings(theme: DuxtTheme): string[] {
  if (typeof theme.accent !== 'object') return [];
  const tokens = themeTokens(theme);
  return MODES.flatMap((mode) => {
    const values = { ...NEUTRAL_SURFACES[mode], ...tokens[mode] };
    return ACCENT_PAIRS.flatMap(([front, back]) => {
      const ratio = themeContrast(values[front]!, values[back]!);
      if (ratio >= AA) return [];
      // Rounded down, so that 4.499 never reads as the 4.5 it misses.
      const shown = (Math.floor(ratio * 100) / 100).toFixed(2);
      return [
        `duxt.theme.accent.${mode}: --${front} on --${back} has a contrast ` +
          `of ${shown}:1, below the ${AA}:1 of WCAG AA.`
      ];
    });
  });
}

/** The stylesheet for a selection, or undefined where it sets nothing. */
export function themeCss(theme: DuxtTheme): string | undefined {
  const { light, dark } = themeTokens(theme);
  const lines = (tokens: ThemeTokens) =>
    Object.entries(tokens)
      .map(
        ([name, value]) =>
          `    --${DIRECT_TOKENS.has(name) ? '' : 'duxt-preset-'}${name}: ${value};`
      )
      .join('\n');
  if (!Object.keys(light).length) return;

  // The first line repeats Tailwind's order, so the layer below comes after
  // `theme` even where this file is read before `duxt.css`.
  return `@layer theme, base, components, utilities;

@layer {
  :root {
${lines(light)}
  }

  .dark {
${lines(dark)}
  }
}
`;
}

type HighlightTheme = string | Partial<Record<string, string>>;

interface HighlightConfig {
  content?: {
    build?: { markdown?: { highlight?: false | { theme?: HighlightTheme } } };
  };
}

/**
 * The code pair, in the option Content colours fences with.
 *
 * A theme somebody wrote in a `nuxt.config.ts` wins. The merged option no
 * longer says who wrote it, so every layer but duxt's own is asked. An object
 * may name one mode only, and the preset then fills the other.
 */
function setFenceThemes(nuxt: Nuxt, layerDir: string, code: DuxtTheme['code']) {
  if (!code) return;
  const highlight = (nuxt.options as HighlightConfig).content?.build?.markdown
    ?.highlight;
  if (!highlight) return;

  // Real paths, because pnpm reaches the installed layer through a link.
  const own = realpathSync(layerDir);
  const written = nuxt.options._layers
    .filter((layer) => realpathSync(layer.cwd) !== own)
    .map((layer) => {
      const option = (layer.config as HighlightConfig).content?.build?.markdown
        ?.highlight;
      return option ? option.theme : undefined;
    })
    .filter((theme) => theme !== undefined);
  if (written.some((theme) => typeof theme === 'string')) return;

  const { light, dark } = themeCodes[code].shiki;
  highlight.theme = Object.assign(
    { default: light, dark },
    ...written.toReversed()
  ) as HighlightTheme;
}

/** Applies `duxt.theme`: tokens, font files and both highlighters. */
export function setupTheme(nuxt: Nuxt, layerDir: string, input: unknown) {
  const theme = resolveTheme(input);
  for (const warning of accentWarnings(theme))
    console.warn(`[duxt] ${warning}`);

  const css = themeCss(theme);
  if (css) {
    const filename = 'duxt-theme.css';
    nuxt.options.build.templates.push({
      filename,
      write: true,
      getContents: () => css
    });
    const { body, heading } = themeFontPair(theme.font);
    // Resolved from the layer, whose dependencies the font packages are.
    const files = [...new Set([body, heading])]
      .flatMap((name) => themeFonts[name].files)
      .map((file) => require_.resolve(file));
    nuxt.options.css.push(...files, join(nuxt.options.buildDir, filename));
    // A package manager may keep the packages outside the project, where
    // Vite's development server refuses to read.
    const server = ((nuxt.options.vite ??= {}).server ??= {});
    const fs = (server.fs ??= {});
    fs.allow = [...(fs.allow ?? []), ...new Set(files.map(dirname))];
  }

  const { light, dark } = themeCodes[theme.code ?? 'github'].shiki;
  setFenceThemes(nuxt, layerDir, theme.code);
  nuxt.options.build.templates.push(
    {
      filename: 'duxt-code-themes.mjs',
      // Literal imports, so that only the chosen pair is ever built.
      getContents: () =>
        [
          `export const names = ${JSON.stringify({ light, dark })};`,
          'export const load = () => [',
          `  import('shiki/themes/${light}.mjs'),`,
          `  import('shiki/themes/${dark}.mjs')`,
          '];',
          ''
        ].join('\n')
    },
    {
      filename: 'types/duxt-code-themes.d.ts',
      write: true,
      getContents: () =>
        [
          "declare module '#build/duxt-code-themes.mjs' {",
          '  export const names: { light: string; dark: string };',
          '  export const load: () => Promise<unknown>[];',
          '}',
          ''
        ].join('\n')
    }
  );
  nuxt.hook('prepare:types', ({ references }) => {
    references.push({
      path: join(nuxt.options.buildDir, 'types/duxt-code-themes.d.ts')
    });
  });
}
