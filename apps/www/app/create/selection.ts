import { baseColours } from './colours';
import { parseThemeColor } from '@duxt/lib/theme-color';
import { accentContrastFailures } from '@duxt/lib/theme-contrast';
import type {
  DuxtTheme,
  ThemeAccent,
  ThemeActiveItem,
  ThemeBase,
  ThemeCode,
  ThemeCodeFont,
  ThemeDensity,
  ThemeFont,
  ThemeModes,
  ThemeRadius,
  ThemeReadingWidth
} from '@duxt/lib/theme-presets';
import {
  themeAccents,
  themeActiveItems,
  themeBases,
  themeCodeFonts,
  themeCodes,
  themeDefaults,
  themeDensities,
  themeFontPair,
  themeFonts,
  themeRadii,
  themeReadingWidths
} from '@duxt/lib/theme-presets';

/** One value per axis of `duxt.theme`. `none` is a site without an accent. */
export interface CreateSelection {
  base: ThemeBase | ThemeModes<string>;
  accent: ThemeAccent | 'none' | ThemeModes<string>;
  radius: ThemeRadius;
  body: ThemeFont;
  heading: ThemeFont;
  code: ThemeCode;
  codeFont: ThemeCodeFont;
  readingWidth: ThemeReadingWidth;
  density: ThemeDensity;
  activeItem: ThemeActiveItem;
}
export type CreateAxis = keyof CreateSelection;

/** What the controls hold. Either colour can be unfinished here. */
export interface CreateDraft extends Omit<CreateSelection, 'base' | 'accent'> {
  base: ThemeBase | 'custom';
  customBase: ThemeModes<string>;
  accent: ThemeAccent | 'none' | 'custom';
  custom: ThemeModes<string>;
}

/** What a site gets that writes no `duxt.theme`. */
export const createDefaults = {
  base: themeDefaults.base,
  accent: themeDefaults.accent ?? 'none',
  radius: themeDefaults.radius,
  ...themeFontPair(themeDefaults.font),
  code: themeDefaults.code,
  codeFont: themeDefaults.codeFont,
  readingWidth: themeDefaults.readingWidth,
  density: themeDefaults.density,
  activeItem: themeDefaults.activeItem
} satisfies CreateSelection;

export function createDraft(
  selection: CreateSelection = createDefaults
): CreateDraft {
  const { base, accent, ...rest } = selection;
  return {
    ...rest,
    base: typeof base === 'string' ? base : 'custom',
    customBase:
      typeof base === 'string' ? { light: '', dark: '' } : { ...base },
    accent: typeof accent === 'string' ? accent : 'custom',
    custom: typeof accent === 'string' ? { light: '', dark: '' } : { ...accent }
  };
}

const names = <T extends string>(catalogue: Record<T, unknown>) =>
  Object.keys(catalogue) as T[];

export const createChoices = {
  base: names(themeBases),
  accent: ['none' as const, ...names(themeAccents)],
  radius: names(themeRadii),
  body: names(themeFonts),
  heading: names(themeFonts),
  code: names(themeCodes),
  codeFont: names(themeCodeFonts),
  readingWidth: names(themeReadingWidths),
  density: names(themeDensities),
  activeItem: names(themeActiveItems)
};

/** The selection as `duxt.theme` takes it. */
export const toTheme = (selection: CreateSelection): DuxtTheme => ({
  // Published versions take only base names. The stylesheet supplies a
  // custom base on top of neutral, just as it does in the preview.
  base: typeof selection.base === 'string' ? selection.base : 'neutral',
  accent: selection.accent === 'none' ? undefined : selection.accent,
  radius: selection.radius,
  font: { body: selection.body, heading: selection.heading },
  code: selection.code,
  codeFont: selection.codeFont,
  readingWidth: selection.readingWidth,
  density: selection.density,
  activeItem: selection.activeItem
});

/** Why a value is not in the preview. */
export type CreateProblem =
  | { reason: 'incomplete' | 'invalid'; modes: ('light' | 'dark')[] }
  | {
      reason: 'contrast';
      modes: ('light' | 'dark')[];
      /** The lowest contrast, as text. */
      ratio: string;
    };

const MODES = ['light', 'dark'] as const;

function contrastProblem(
  selection: CreateSelection
): CreateProblem | undefined {
  if (selection.accent === 'none') return;
  const failures = accentContrastFailures(
    toTheme(selection),
    typeof selection.base === 'string'
      ? undefined
      : baseColours(selection.base, false)
  );
  if (!failures.length) return;
  return {
    reason: 'contrast',
    modes: MODES.filter((mode) =>
      failures.some((failure) => failure.mode === mode)
    ),
    ratio: failures
      .map(({ shown }) => shown)
      .sort((one, other) => Number(one) - Number(other))[0]!
  };
}

/** Named palettes are a single choice. Once a pair is editable, keep the
 * last accepted value only in the mode that failed. */
export function acceptDraft(
  accepted: CreateSelection,
  { base, customBase, accent, custom, ...rest }: CreateDraft
): {
  selection: CreateSelection;
  problems: Partial<Record<CreateAxis, CreateProblem>>;
} {
  const problems: Partial<Record<CreateAxis, CreateProblem>> = {};
  function colour<A extends 'base' | 'accent'>(
    axis: A,
    values: ThemeModes<string>
  ) {
    const pair = { light: values.light.trim(), dark: values.dark.trim() };
    const modes = MODES.filter((name) => !parseThemeColor(pair[name]));
    if (!modes.length) return pair;
    problems[axis] = {
      reason: modes.some((name) => pair[name]) ? 'invalid' : 'incomplete',
      modes
    };
    const previous = accepted[axis];
    if (typeof previous === 'string') return previous;
    for (const name of modes) pair[name] = previous[name];
    return pair;
  }
  const wanted: CreateSelection = {
    ...rest,
    base: base === 'custom' ? colour('base', customBase) : base,
    accent: accent === 'custom' ? colour('accent', custom) : accent
  };
  if (!contrastProblem(wanted)) return { selection: wanted, problems };

  let selection = { ...accepted, ...rest };
  for (const axis of ['base', 'accent'] as const) {
    const value = wanted[axis];
    const next = { ...selection, [axis]: value };
    const problem = contrastProblem(next);
    if (!problem) {
      selection = next;
      continue;
    }
    problems[axis] ??= problem;
    const previous = accepted[axis];
    if (typeof value !== 'string' && typeof previous !== 'string') {
      const pair = { ...value };
      for (const name of problem.modes) pair[name] = previous[name];
      selection = { ...selection, [axis]: pair };
    }
  }
  return { selection, problems };
}

/** A random selection of presets that passes the contrast rule. */
export function shuffleSelection(
  current: CreateSelection,
  random: () => number = Math.random
): CreateSelection & { base: ThemeBase; accent: ThemeAccent | 'none' } {
  const pick = <T>(values: readonly T[]) =>
    values[Math.floor(random() * values.length)]!;
  for (;;) {
    const next = {
      base: pick(createChoices.base),
      accent: pick(createChoices.accent),
      radius: pick(createChoices.radius),
      body: pick(createChoices.body),
      heading: pick(createChoices.heading),
      code: pick(createChoices.code),
      codeFont: pick(createChoices.codeFont),
      readingWidth: pick(createChoices.readingWidth),
      density: pick(createChoices.density),
      activeItem: pick(createChoices.activeItem)
    };
    const same = (Object.keys(next) as CreateAxis[]).every(
      (axis) => next[axis] === current[axis]
    );
    if (!same && !contrastProblem(next)) return next;
  }
}
