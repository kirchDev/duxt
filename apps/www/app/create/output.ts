import { themeTokens } from '@duxt/lib/theme-presets';
import { type CreateSelection, toTheme } from './selection';

/** The same in every language. */
export const createCommand =
  'npm create nuxt@latest my-docs -- -t gh:kirchDev/duxt/starters/default';

export const createCssEntry = "css: ['~/assets/css/main.css'],";

const quote = (value: string) => `'${value}'`;

/** The `theme` entry of `app/app.config.ts`, with every axis written out. */
export function themeEntry(selection: CreateSelection): string {
  const { accent } = selection;
  const written =
    accent === 'none'
      ? 'undefined'
      : typeof accent === 'string'
        ? quote(accent)
        : `{ light: ${quote(accent.light)}, dark: ${quote(accent.dark)} }`;
  return `theme: {
  base: ${quote(selection.base)},
  accent: ${written},
  radius: ${quote(selection.radius)},
  font: { body: ${quote(selection.body)}, heading: ${quote(selection.heading)} },
  code: ${quote(selection.code)}
},`;
}

/** The stylesheet for a custom accent, and nothing for a preset. */
export function accentCss({ accent }: CreateSelection): string | undefined {
  if (typeof accent === 'string') return;
  const tokens = themeTokens({ accent });
  const block = (selector: string, values: Record<string, string>) =>
    `${selector} {\n${Object.entries(values)
      .map(([name, value]) => `  --${name}: ${value};`)
      .join('\n')}\n}`;
  return `${block(':root', tokens.light)}\n\n${block('.dark', tokens.dark)}\n`;
}

/** The tokens the preview draws a selection with. */
export const previewTokens = (selection: CreateSelection) =>
  themeTokens(toTheme(selection));
