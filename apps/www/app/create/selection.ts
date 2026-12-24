import { parseThemeColor } from '@duxt/lib/theme-color';
import { accentContrastFailures } from '@duxt/lib/theme-contrast';
import type {
  DuxtTheme,
  ThemeAccent,
  ThemeBase,
  ThemeCode,
  ThemeFont,
  ThemeModes,
  ThemeRadius
} from '@duxt/lib/theme-presets';
import {
  themeAccents,
  themeBases,
  themeCodes,
  themeDefaults,
  themeFontPair,
  themeFonts,
  themeRadii
} from '@duxt/lib/theme-presets';

/** One value per axis of `duxt.theme`. `none` is a site without an accent. */
export interface CreateSelection {
  base: ThemeBase;
  accent: ThemeAccent | 'none' | ThemeModes<string>;
  radius: ThemeRadius;
  body: ThemeFont;
  heading: ThemeFont;
  code: ThemeCode;
}
export type CreateAxis = keyof CreateSelection;

/** What the controls hold. A custom accent can be unfinished here. */
export interface CreateDraft extends Omit<CreateSelection, 'accent'> {
  accent: ThemeAccent | 'none' | 'custom';
  custom: ThemeModes<string>;
}

/** What a site gets that writes no `duxt.theme`. */
export const createDefaults = {
  base: themeDefaults.base,
  accent: themeDefaults.accent ?? 'none',
  radius: themeDefaults.radius,
  ...themeFontPair(themeDefaults.font),
  code: themeDefaults.code
} satisfies CreateSelection;

export const createDraft = (): CreateDraft => ({
  ...createDefaults,
  custom: { light: '', dark: '' }
});

const names = <T extends string>(catalogue: Record<T, unknown>) =>
  Object.keys(catalogue) as T[];

export const createChoices = {
  base: names(themeBases),
  accent: ['none' as const, ...names(themeAccents)],
  radius: names(themeRadii),
  body: names(themeFonts),
  heading: names(themeFonts),
  code: names(themeCodes)
};

/** The selection as `duxt.theme` takes it. */
export const toTheme = (selection: CreateSelection): DuxtTheme => ({
  base: selection.base,
  accent: selection.accent === 'none' ? undefined : selection.accent,
  radius: selection.radius,
  font: { body: selection.body, heading: selection.heading },
  code: selection.code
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
  const failures = accentContrastFailures(toTheme(selection));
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

function customProblem(custom: ThemeModes<string>): CreateProblem | undefined {
  const empty = MODES.filter((mode) => !custom[mode].trim());
  if (empty.length) return { reason: 'incomplete', modes: empty };
  const invalid = MODES.filter((mode) => !parseThemeColor(custom[mode]));
  if (invalid.length) return { reason: 'invalid', modes: invalid };
}

/**
 * Takes over what the controls hold, as far as it passes the contrast rule in
 * both modes. A value that does not pass stays out and leaves the accepted one
 * of its axis; the other axes still apply.
 */
export function acceptDraft(
  accepted: CreateSelection,
  { custom, accent, ...rest }: CreateDraft
): {
  selection: CreateSelection;
  problems: Partial<Record<CreateAxis, CreateProblem>>;
} {
  const problems: Partial<Record<CreateAxis, CreateProblem>> = {};
  const unfinished = accent === 'custom' ? customProblem(custom) : undefined;
  if (unfinished) problems.accent = unfinished;

  const wanted: CreateSelection = {
    ...rest,
    accent: unfinished
      ? accepted.accent
      : accent === 'custom'
        ? { light: custom.light.trim(), dark: custom.dark.trim() }
        : accent
  };
  if (!contrastProblem(wanted)) return { selection: wanted, problems };

  let selection = accepted;
  for (const axis of Object.keys(wanted) as CreateAxis[]) {
    const next = { ...selection, [axis]: wanted[axis] };
    const problem = contrastProblem(next);
    if (problem) problems[axis] ??= problem;
    else selection = next;
  }
  return { selection, problems };
}

/** A random selection of presets that passes the contrast rule. */
export function shuffleSelection(
  current: CreateSelection,
  random: () => number = Math.random
): CreateSelection & { accent: ThemeAccent | 'none' } {
  const pick = <T>(values: readonly T[]) =>
    values[Math.floor(random() * values.length)]!;
  for (;;) {
    const next = {
      base: pick(createChoices.base),
      accent: pick(createChoices.accent),
      radius: pick(createChoices.radius),
      body: pick(createChoices.body),
      heading: pick(createChoices.heading),
      code: pick(createChoices.code)
    };
    const same = (Object.keys(next) as CreateAxis[]).every(
      (axis) => next[axis] === current[axis]
    );
    if (!same && !contrastProblem(next)) return next;
  }
}
