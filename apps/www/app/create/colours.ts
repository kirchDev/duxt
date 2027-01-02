import { parseThemeColor, themeContrast } from '@duxt/lib/theme-color';
import { THEME_CONTRAST } from '@duxt/lib/theme-contrast';
import type { ThemeModes, ThemeTokens } from '@duxt/lib/theme-presets';

/** Native colour inputs read six sRGB digits. Keep the text field lossless. */
function channels(value: string) {
  return parseThemeColor(value)?.map(
    (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)
  );
}

const hex = (rgb: number[]) =>
  '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

export function colourHex(value: string) {
  const rgb = channels(value);
  return rgb && hex(rgb);
}

/**
 * Use the chosen colour as the actual page background. Derive the other
 * surfaces towards the readable end of the range. On a mid-tone there may
 * be little room for a different surface before the text would lose AA.
 */
function palette(background: string, primary: boolean): ThemeTokens {
  const rgb = channels(background)!;
  const dark =
    themeContrast('#fff', background) > themeContrast('#000', background);
  const end = dark ? 255 : 0;
  const shade = (amount: number) => hex(rgb.map((v) => v + (end - v) * amount));
  const ink = shade(1);
  let depth = dark ? 0.11 : 0.04;
  while (depth > 0 && themeContrast(ink, shade(depth)) < THEME_CONTRAST)
    depth = Math.max(0, depth - 0.01);
  const muted = depth ? shade(depth) : background;
  const card = dark && depth ? shade(depth / 2) : background;
  const text = (start: number) => {
    for (let amount = start; amount < 1; amount += 0.01) {
      const colour = shade(amount);
      if (themeContrast(colour, muted) >= THEME_CONTRAST) return colour;
    }
    return ink;
  };
  const foreground = text(0.94);
  const border = shade(dark ? 0.17 : 0.12);
  return {
    background,
    foreground,
    card,
    'card-foreground': foreground,
    popover: card,
    'popover-foreground': foreground,
    secondary: muted,
    'secondary-foreground': foreground,
    muted,
    'muted-foreground': text(dark ? 0.55 : 0.56),
    accent: muted,
    'accent-foreground': foreground,
    border,
    input: border,
    ...(primary
      ? {
          primary: foreground,
          'primary-foreground': background,
          ring: text(0.5)
        }
      : {})
  };
}

/** A named or custom accent supplies its own primary and focus ring. */
export function baseColours(
  base: ThemeModes<string>,
  primary: boolean
): ThemeModes<ThemeTokens> {
  return {
    light: palette(base.light, primary),
    dark: palette(base.dark, primary)
  };
}
