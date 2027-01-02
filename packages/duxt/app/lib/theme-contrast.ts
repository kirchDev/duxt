import { themeContrast } from './theme-color';
import {
  type DuxtTheme,
  type ThemeModes,
  type ThemeTokens,
  themeTokens
} from './theme-presets';

/** WCAG AA for body text. */
export const THEME_CONTRAST = 4.5;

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
 * Every pair the accent of a selection leaves below AA. Expects a valid
 * selection. The build warns about these, duxt.app's create page refuses them.
 */
export function accentContrastFailures(
  theme: DuxtTheme,
  surfaces?: ThemeModes<ThemeTokens>
) {
  if (theme.accent === undefined) return [];
  const tokens = themeTokens(theme);
  return (['light', 'dark'] as const).flatMap((mode) => {
    const values = {
      ...NEUTRAL_SURFACES[mode],
      ...tokens[mode],
      ...surfaces?.[mode]
    };
    return ACCENT_PAIRS.flatMap(([front, back]) => {
      const ratio = themeContrast(values[front]!, values[back]!);
      // Rounded down, so that 4.499 never reads as the 4.5 it misses.
      const shown = (Math.floor(ratio * 100) / 100).toFixed(2);
      return ratio >= THEME_CONTRAST ? [] : [{ mode, front, back, shown }];
    });
  });
}
