import { describe, expect, it, vi } from 'vitest';
import {
  themeAccents,
  themeBases,
  themeCodes,
  themeFonts,
  themeRadii,
  themeTokens
} from '../../../packages/duxt/app/lib/theme-presets';
import { accentContrastFailures } from '../../../packages/duxt/app/lib/theme-contrast';
import { resolveTheme } from '../../../packages/duxt/build/config/theme';
import { accentCss, previewTokens, themeEntry } from '../app/create/output';
import {
  acceptDraft,
  createChoices,
  createDefaults,
  createDraft,
  type CreateDraft,
  shuffleSelection,
  toTheme
} from '../app/create/selection';

const draft = (changes: Partial<CreateDraft>): CreateDraft => ({
  ...createDraft(),
  ...changes
});
const own = { light: '#4f46e5', dark: '#818cf8' };

/** The written entry, read the way a site's `app.config.ts` reads it. */
const written = (entry: string) =>
  JSON.parse(
    entry
      .replace(/^theme: /, '')
      .replace(/,$/, '')
      .replaceAll(/(\w+):/g, '"$1":')
      .replaceAll("'", '"')
      .replace('"accent": undefined,', '')
  );

it('starts at the look of a site without duxt.theme', () => {
  expect(previewTokens(createDefaults)).toEqual(themeTokens({}));
  expect(acceptDraft(createDefaults, createDraft())).toEqual({
    selection: createDefaults,
    problems: {}
  });
});

it('takes the defaults from the layer', async () => {
  const other = {
    base: 'zinc',
    accent: 'blue',
    radius: 'lg',
    font: 'inter',
    code: 'github-default'
  };
  vi.resetModules();
  vi.doMock(
    '../../../packages/duxt/app/lib/theme-presets',
    async (original) => ({
      ...(await original<object>()),
      themeDefaults: other
    })
  );
  try {
    const selection = await import('../app/create/selection');
    const { font, ...rest } = other;
    const expected = { ...rest, body: font, heading: font };
    expect(selection.createDefaults).toEqual(expected);
    expect(selection.createDraft()).toMatchObject(expected);
  } finally {
    vi.doUnmock('../../../packages/duxt/app/lib/theme-presets');
    vi.resetModules();
  }
});

it('offers every name of the catalogue', () => {
  expect(createChoices).toEqual({
    base: Object.keys(themeBases),
    accent: ['none', ...Object.keys(themeAccents)],
    radius: Object.keys(themeRadii),
    body: Object.keys(themeFonts),
    heading: Object.keys(themeFonts),
    code: Object.keys(themeCodes)
  });
});

describe('a custom accent', () => {
  it.each([
    [{ light: '', dark: '' }, 'incomplete', ['light', 'dark']],
    [{ light: '#4f46e5', dark: ' ' }, 'incomplete', ['dark']],
    [{ light: 'red', dark: '#818cf8' }, 'invalid', ['light']],
    [{ light: '#4f46e5', dark: '#818cf880' }, 'invalid', ['dark']],
    [{ light: '#ffff00', dark: '#818cf8' }, 'contrast', ['light']],
    [{ light: '#4f46e5', dark: '#222222' }, 'contrast', ['dark']],
    [{ light: '#ffff00', dark: '#222222' }, 'contrast', ['light', 'dark']]
  ])('%o is %s in %o', (custom, reason, modes) => {
    const before = { ...createDefaults, accent: 'violet' as const };
    const { selection, problems } = acceptDraft(
      before,
      draft({ accent: 'custom', custom, radius: 'lg' })
    );
    expect(problems).toEqual({
      accent: expect.objectContaining({ reason, modes })
    });
    // The other axes still apply.
    expect(selection).toEqual({ ...before, radius: 'lg' });
  });

  it('is accepted when both modes pass, without the space around it', () => {
    const custom = { light: ' #4f46e5 ', dark: own.dark };
    expect(
      acceptDraft(createDefaults, draft({ accent: 'custom', custom }))
    ).toEqual({ selection: { ...createDefaults, accent: own }, problems: {} });
  });
});

it('checks the whole selection, so a base can fail with an accepted accent', () => {
  // Passes on the page of `neutral`, and misses on the bluer card of `slate`.
  const limit = Array.from({ length: 256 }, (_, at) => {
    const part = at.toString(16).padStart(2, '0');
    return { light: '#4f46e5', dark: `#${part}${part}${part}` };
  }).find(
    (accent) => !accentContrastFailures({ base: 'neutral', accent }).length
  )!;
  const before = { ...createDefaults, accent: limit };
  const failing = Object.keys(themeBases).filter(
    (base) =>
      accentContrastFailures({ base: base as 'slate', accent: limit }).length
  );
  expect(failing.length).toBeGreaterThan(0);
  for (const base of failing) {
    const { selection, problems } = acceptDraft(
      before,
      draft({ accent: 'custom', custom: limit, base: base as 'slate' })
    );
    expect(selection).toEqual(before);
    expect(problems.base).toMatchObject({
      reason: 'contrast',
      modes: ['dark']
    });
  }
});

it('shuffles to another accepted combination of presets', () => {
  let current = createDefaults;
  for (let run = 0; run < 500; run++) {
    const next = shuffleSelection(current);
    expect(next).not.toEqual(current);
    expect(typeof next.accent).toBe('string');
    expect(accentContrastFailures(toTheme(next))).toEqual([]);
    current = next;
  }
});

it('draws again when the first draw is the current selection', () => {
  const draws = [0, 0, 0, 0, 0, 0, 0.99, 0, 0, 0, 0, 0];
  const first = {
    base: 'neutral',
    accent: 'none',
    radius: 'none',
    body: 'system',
    heading: 'system',
    code: 'github'
  } as const;
  expect(shuffleSelection(first, () => draws.shift()!)).toEqual({
    ...first,
    base: 'gray'
  });
});

describe('the output', () => {
  const selection = {
    base: 'slate',
    accent: 'violet',
    radius: 'lg',
    body: 'inter',
    heading: 'geist',
    code: 'github-default'
  } as const;

  it('writes every axis', () => {
    expect(themeEntry(selection)).toBe(`theme: {
  base: 'slate',
  accent: 'violet',
  radius: 'lg',
  font: { body: 'inter', heading: 'geist' },
  code: 'github-default'
},`);
    expect(accentCss(selection)).toBeUndefined();
  });

  it.each([selection, createDefaults, { ...selection, accent: own }])(
    'is what the build accepts and the preview shows: %o',
    (selection) => {
      const theme = resolveTheme(written(themeEntry(selection)));
      const { accent, ...rest } = toTheme(selection);
      expect(theme).toEqual(accent === undefined ? rest : { accent, ...rest });
    }
  );

  it('writes the default accent as nothing', () => {
    expect(themeEntry(createDefaults)).toContain('accent: undefined,');
    expect(resolveTheme({ accent: undefined })).toEqual({ accent: undefined });
  });

  it('gives a custom accent as CSS for both modes', () => {
    expect(accentCss({ ...selection, accent: own })).toBe(`:root {
  --primary: #4f46e5;
  --primary-foreground: oklch(1 0 0);
  --ring: #4f46e5;
}

.dark {
  --primary: #818cf8;
  --primary-foreground: oklch(0 0 0);
  --ring: #818cf8;
  --duxt-comparison-fill: 20%;
}
`);
  });
});
