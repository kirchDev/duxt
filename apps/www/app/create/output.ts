import { baseColours } from './colours';
import { themeTokens } from '@duxt/lib/theme-presets';
import { createDefaults, type CreateSelection, toTheme } from './selection';

/** The same in every language. */
export const createCommand =
  'npm create nuxt@latest my-docs -- -t gh:kirchDev/duxt/starters/default';

export const createCssEntry = "css: ['~/assets/css/main.css'],";

const quote = (value: string) => `'${value}'`;

/** Keep exports compatible with earlier layers until a new option is used. */
export function extraOptions(selection: CreateSelection) {
  return (
    ['codeFont', 'readingWidth', 'density', 'activeItem'] as const
  ).filter((axis) => selection[axis] !== createDefaults[axis]);
}

/** The `theme` entry of `app/app.config.ts`. */
export function themeEntry(selection: CreateSelection): string {
  const { accent } = selection;
  const written =
    accent === 'none'
      ? 'undefined'
      : typeof accent === 'string'
        ? quote(accent)
        : `{ light: ${quote(accent.light)}, dark: ${quote(accent.dark)} }`;
  return `theme: {
  base: ${quote(toTheme(selection).base!)},
  accent: ${written},
  radius: ${quote(selection.radius)},
  font: { body: ${quote(selection.body)}, heading: ${quote(selection.heading)} },
  code: ${quote(selection.code)}${extraOptions(selection)
    .map((axis) => `,\n  ${axis}: ${quote(selection[axis])}`)
    .join('')}
},`;
}

/** Custom backgrounds are CSS overrides on top of the published base. */
function backgroundTokens({ base, accent }: CreateSelection) {
  return typeof base === 'string'
    ? undefined
    : baseColours(base, accent === 'none');
}

/** The preview and the exported stylesheet use the same surface colours. */
export function customCss(selection: CreateSelection): string | undefined {
  const base = backgroundTokens(selection);
  const accent =
    typeof selection.accent === 'string'
      ? undefined
      : themeTokens({ accent: selection.accent });
  if (!base && !accent) return;
  const tokens = {
    light: { ...base?.light, ...accent?.light },
    dark: { ...base?.dark, ...accent?.dark }
  };
  const block = (selector: string, values: Record<string, string>) =>
    `${selector} {\n${Object.entries(values)
      .map(([name, value]) => `  --${name}: ${value};`)
      .join('\n')}\n}`;
  return `${block(':root', tokens.light)}\n\n${block('.dark', tokens.dark)}\n`;
}

/** The tokens the preview draws a selection with. */
export function previewTokens(selection: CreateSelection) {
  const tokens = themeTokens(toTheme(selection));
  const base = backgroundTokens(selection);
  return {
    light: { ...tokens.light, ...base?.light },
    dark: { ...tokens.dark, ...base?.dark }
  };
}
