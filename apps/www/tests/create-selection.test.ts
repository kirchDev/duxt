import { describe, expect, it, vi } from 'vitest';
import {
  themeAccents,
  themeActiveItems,
  themeBases,
  themeCodeFonts,
  themeCodes,
  themeDensities,
  themeFonts,
  themeRadii,
  themeReadingWidths,
  themeTokens
} from '../../../packages/duxt/app/lib/theme-presets';
import { themeContrast } from '../../../packages/duxt/app/lib/theme-color';
import {
  accentContrastFailures,
  THEME_CONTRAST
} from '../../../packages/duxt/app/lib/theme-contrast';
import { resolveTheme } from '../../../packages/duxt/build/config/theme';
import { baseColours, colourHex } from '../app/create/colours';
import { customCss, previewTokens, themeEntry } from '../app/create/output';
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
    code: 'github-default',
    codeFont: 'jetbrains-mono',
    readingWidth: 'wide',
    density: 'compact',
    activeItem: 'background'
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
    code: Object.keys(themeCodes),
    codeFont: Object.keys(themeCodeFonts),
    readingWidth: Object.keys(themeReadingWidths),
    density: Object.keys(themeDensities),
    activeItem: Object.keys(themeActiveItems)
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

describe('a custom base', () => {
  const base = { light: '#fdf9f3', dark: '#15111b' };
  const accent = { light: '#5835b6', dark: '#ba99ff' };

  it('converts an opaque colour for the native picker', () => {
    expect(colourHex('#123')).toBe('#112233');
    expect(colourHex('#BA99FFff')).toBe('#ba99ff');
    expect(colourHex('oklch(1 0 0)')).toBe('#ffffff');
    expect(colourHex('oklch(0 0 0)')).toBe('#000000');
    expect(colourHex('#ff00ff33')).toBeUndefined();
  });

  it.each([
    ['', 'incomplete'],
    ['#abcd', 'invalid'],
    [accent.light, 'contrast']
  ])('keeps the previous background for %s (%s)', (light, reason) => {
    const before = { ...createDefaults, base, accent };
    const { selection, problems } = acceptDraft(before, {
      ...createDraft(before),
      customBase: { ...base, light },
      radius: 'lg'
    });
    expect(selection).toEqual({ ...before, radius: 'lg' });
    expect(problems).toEqual({
      base: expect.objectContaining({ reason, modes: ['light'] })
    });
  });

  it('accepts edits in light when both dark colours have too little contrast', () => {
    const before = {
      ...createDefaults,
      base: { light: '#a60707', dark: '#827d7d' },
      accent: { light: '#fee1e1', dark: '#330000' }
    };
    const { selection, problems } = acceptDraft(before, {
      ...createDraft(before),
      customBase: { light: '#b30000', dark: '#a70202' },
      custom: { light: '#ffeeee', dark: '#723c3c' }
    });
    expect(selection).toEqual({
      ...before,
      base: { light: '#b30000', dark: before.base.dark },
      accent: { light: '#ffeeee', dark: before.accent.dark }
    });
    expect(problems).toMatchObject({
      base: { reason: 'contrast', modes: ['dark'] },
      accent: { reason: 'contrast', modes: ['dark'] }
    });
  });

  it.each(['', '#1234', accent.light])(
    'accepts a dark background with an unfinished or unreadable light value of %s',
    (light) => {
      const before = { ...createDefaults, base, accent };
      const { selection, problems } = acceptDraft(before, {
        ...createDraft(before),
        customBase: { light, dark: '#160c18' }
      });
      expect(selection.base).toEqual({ light: base.light, dark: '#160c18' });
      expect(problems.base?.modes).toEqual(['light']);
    }
  );

  it('keeps text readable on the page, cards and muted surfaces', () => {
    const greys = Array.from(
      { length: 256 },
      (_, i) => '#' + i.toString(16).padStart(2, '0').repeat(3)
    );
    for (const background of [
      ...greys,
      '#ff0000',
      '#00ff00',
      '#0000ff',
      'oklch(53% 0.22 90)'
    ]) {
      const tokens = baseColours(
        { light: background, dark: background },
        true
      ).light;
      expect(tokens.background).toBe(background);
      for (const ink of ['foreground', 'muted-foreground'])
        for (const surface of ['background', 'card', 'muted'])
          expect(
            themeContrast(tokens[ink]!, tokens[surface]!)
          ).toBeGreaterThanOrEqual(THEME_CONTRAST);
      expect(
        themeContrast(tokens.primary!, tokens['primary-foreground']!)
      ).toBeGreaterThanOrEqual(THEME_CONTRAST);
    }
  });

  it.each(['none', 'violet', accent] as const)(
    'exports the same tokens as the preview with accent %o',
    (accent) => {
      const selection = { ...createDefaults, base, accent };
      const theme = resolveTheme(written(themeEntry(selection)));
      expect(theme.base).toBe('neutral');
      const tokens = themeTokens(theme);
      const css = customCss(selection)!;
      for (const mode of ['light', 'dark'] as const) {
        const selector = mode === 'light' ? ':root' : '.dark';
        const block = css.split(selector + ' {')[1]!.split('}')[0]!;
        const overrides = Object.fromEntries(
          Array.from(
            block.matchAll(/--([\w-]+): ([^;]+);/g),
            ([, key, value]) => [key, value]
          )
        );
        expect(overrides.background).toBe(base[mode]);
        expect({ ...tokens[mode], ...overrides }).toEqual(
          previewTokens(selection)[mode]
        );
      }
    }
  );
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
  const count = Object.keys(createChoices).length;
  const draws = Array.from({ length: count * 2 }, (_, index) =>
    index === count ? 0.99 : 0
  );
  const first = {
    base: 'neutral',
    accent: 'none',
    radius: 'none',
    body: 'system',
    heading: 'system',
    code: 'github',
    codeFont: 'system',
    readingWidth: 'narrow',
    density: 'compact',
    activeItem: 'bar'
  } as const;
  expect(shuffleSelection(first, () => draws.shift()!)).toEqual({
    ...first,
    base: 'gray'
  });
});

describe('the output', () => {
  const selection = {
    ...createDefaults,
    base: 'slate',
    accent: 'violet',
    radius: 'lg',
    body: 'inter',
    heading: 'geist',
    code: 'github-default'
  } as const;

  it('omits newer options when a theme uses their defaults', () => {
    expect(themeEntry(selection)).toBe(`theme: {
  base: 'slate',
  accent: 'violet',
  radius: 'lg',
  font: { body: 'inter', heading: 'geist' },
  code: 'github-default'
},`);
    expect(customCss(selection)).toBeUndefined();
  });

  const extended = {
    ...selection,
    codeFont: 'geist-mono',
    readingWidth: 'wide',
    density: 'relaxed',
    activeItem: 'background'
  } as const;
  it('exports selected typography and layout settings as independent keys', () => {
    expect(written(themeEntry(extended))).toMatchObject({
      codeFont: 'geist-mono',
      code: 'github-default',
      readingWidth: 'wide',
      density: 'relaxed',
      activeItem: 'background'
    });
    expect(written(themeEntry({ ...selection, density: 'compact' }))).toEqual({
      ...written(themeEntry(selection)),
      density: 'compact'
    });
  });

  it.each([selection, createDefaults, { ...selection, accent: own }, extended])(
    'is what the build accepts and the preview shows: %o',
    (selection) => {
      const theme = resolveTheme(written(themeEntry(selection)));
      expect(themeTokens(theme)).toEqual(previewTokens(selection));
      expect(theme.code).toEqual(selection.code);
    }
  );

  it('writes the default accent as nothing', () => {
    expect(themeEntry(createDefaults)).toContain('accent: undefined,');
    expect(resolveTheme({ accent: undefined })).toEqual({ accent: undefined });
  });

  it('gives a custom accent as CSS for both modes', () => {
    expect(customCss({ ...selection, accent: own })).toBe(`:root {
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
