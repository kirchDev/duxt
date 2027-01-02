import { expect, it } from 'vitest';
import {
  decodePreset,
  displayPreset,
  encodePreset,
  initialPreview,
  parsePreset,
  sharedPreset,
  type CreatePreset
} from '../app/create/preset';
import {
  createChoices,
  createDefaults,
  createDraft
} from '../app/create/selection';

const example: CreatePreset = {
  selection: {
    ...createDefaults,
    base: 'slate',
    accent: 'violet',
    radius: 'lg',
    body: 'inter',
    heading: 'geist',
    code: 'github-default'
  },
  mode: 'dark',
  view: 'components'
};

it('keeps published codes stable when the catalogue or defaults change', () => {
  expect(encodePreset(example.selection)).toBe('d3Rb');
  expect(decodePreset('d3Rb')).toEqual({ selection: example.selection });
  expect(decodePreset('dBy7')).toEqual({ ...example, view: 'app' });
  expect(decodePreset('dT19')).toEqual(example);
  expect(decodePreset('d000')).toEqual({
    selection: {
      base: 'neutral',
      accent: 'none',
      radius: 'md',
      body: 'system',
      heading: 'system',
      code: 'github',
      codeFont: 'system',
      readingWidth: 'normal',
      density: 'normal',
      activeItem: 'bar'
    }
  });
});

it('round trips every original named combination in both views and modes in four characters', () => {
  const seen = new Set<string>();
  for (const base of createChoices.base)
    for (const accent of createChoices.accent)
      for (const radius of createChoices.radius)
        for (const body of createChoices.body)
          for (const heading of createChoices.heading)
            for (const code of createChoices.code) {
              const selection = {
                ...createDefaults,
                base,
                accent,
                radius,
                body,
                heading,
                code
              };
              const encoded = encodePreset(selection);
              expect(encoded).toMatch(/^d[0-9A-Za-z]{3}$/);
              expect(seen.has(encoded)).toBe(false);
              seen.add(encoded);
              expect(decodePreset(encoded)).toEqual({ selection });
              for (const mode of ['light', 'dark'] as const)
                for (const view of ['app', 'components'] as const)
                  expect(sharedPreset(encoded, mode, view)).toEqual({
                    selection,
                    mode,
                    view
                  });
            }
});

it('round trips every layout and code font without reserving any bits for the preview', () => {
  const seen = new Set<string>();
  const rgb = decodePreset('d017_fnzFREbWDW2upn_')!.selection;
  for (const codeFont of createChoices.codeFont)
    for (const readingWidth of createChoices.readingWidth)
      for (const density of createChoices.density)
        for (const activeItem of createChoices.activeItem) {
          const extra = { codeFont, readingWidth, density, activeItem };
          const selection = { ...example.selection, ...extra };
          const encoded = encodePreset(selection);
          expect(encoded).toMatch(/^(?:d3Rb|e[0-9A-Za-z]{4})$/);
          expect(seen.has(encoded)).toBe(false);
          seen.add(encoded);
          expect(decodePreset(encoded)).toEqual({ selection });
          expect(sharedPreset(encoded, 'dark', 'wiki')).toEqual({
            selection,
            mode: 'dark',
            view: 'wiki'
          });
          const custom = { ...rgb, ...extra };
          const compact = encodePreset(custom);
          expect(displayPreset(compact)).toBe(compact);
          expect(parsePreset('--preset ' + compact)).toEqual({
            selection: custom
          });
        }
  expect(seen.size).toBe(54);
});

it.each([
  { light: '#4f46e5', dark: '#818cf8' },
  { light: '#123F', dark: '#FFF' },
  { light: 'oklch(45% 50% -95deg)', dark: 'oklch(0.82 0.1 265)' },
  { light: '#123456ff', dark: 'oklch(80% 0.12 320 / 100%)' }
])(
  'keeps custom colours losslessly and restores editable fields: %o',
  (accent) => {
    const selection = { ...createDefaults, accent };
    const preset = { selection };
    const encoded = encodePreset(selection);
    expect(encoded).toMatch(/^[a-z0-9._-]+$/i);
    const restored = decodePreset(encoded);
    expect(restored).toEqual(preset);
    const draft = createDraft(restored!.selection);
    expect(draft).toMatchObject({ accent: 'custom', custom: accent });
    draft.custom.light = '';
    expect(restored).toEqual(preset);
  }
);

it('uses one theme code across preview modes and pages', () => {
  expect(parsePreset('--preset d3Rb')).toEqual({
    selection: example.selection
  });
  expect(
    parsePreset('https://duxt.app/create?preset=d3Rb&mode=dark&view=components')
  ).toEqual(example);
  expect(parsePreset('https://duxt.app/create?preset=d3Rb&mode=dark')).toEqual({
    ...example,
    view: 'app'
  });
});

it.each([
  'app',
  'home',
  'showcase',
  'releases',
  'components',
  'wiki',
  'terraform',
  'openapi',
  'bruno'
])(
  'shares %s independently of the theme code and restores it before hydration',
  (view) => {
    const link = `https://duxt.app/create?preset=d3Rb&mode=dark&view=${view}`;
    const expected = { ...example, view };
    expect(parsePreset(link)).toEqual(expected);
    expect(initialPreview('d3Rb', 'dark', view, false)).toEqual(expected);
    expect(initialPreview(undefined, undefined, view, false).view).toBe(view);
    expect(encodePreset(parsePreset(link)!.selection)).toBe('d3Rb');
  }
);

it.each([
  'docs',
  '/create',
  'constructor',
  'https://other.invalid/',
  ['wiki'],
  null
])('opens Docs for %j without accepting a custom frame source', (view) => {
  expect(initialPreview('d3Rb', undefined, view, false).view).toBe('app');
});

it('preserves both custom bases and accents, separately and together', () => {
  const base = { light: '#fffaf0', dark: 'oklch(0.18 0.02 240)' };
  const accent = { light: '#4f46e5', dark: '#818cf8' };
  for (const selection of [
    { ...createDefaults, base },
    { ...createDefaults, base, accent }
  ]) {
    const encoded = encodePreset(selection);
    expect(decodePreset(encoded)).toEqual({ selection });
    expect(decodePreset(encoded + '.fff')).toBeUndefined();
    expect(
      decodePreset(encoded.slice(0, encoded.lastIndexOf('.')))
    ).toBeUndefined();
  }
  expect(decodePreset('d005.nope.000')).toBeUndefined();
  expect(decodePreset('d017.fff.000.fff.000')).toBeUndefined();
});

it.each(['dT19', '  --preset dT19  ', 'dBy7', '--preset dBy7'])(
  'applies only the theme from a legacy code: %s',
  (input) => {
    expect(parsePreset(input)).toEqual({ selection: example.selection });
  }
);

it('restores legacy preview settings from links only', () => {
  expect(parsePreset('https://duxt.app/de-DE/create?preset=dT19#here')).toEqual(
    example
  );
  expect(
    parsePreset('https://duxt.app/create?preset=dT19&mode=light&view=app')
  ).toEqual({
    ...example,
    mode: 'light',
    view: 'app'
  });
});

it.each([
  ['d005.ffffff.0a0a0a', 'd005_wo'],
  ['d017.ffffff.0a0a0a.171717.e5e5e5', 'd017_woX5Q'],
  ['d012.4f46e5.818cf8', 'd012T0blgYz4'],
  ['d017.fdf9f3.15111b.5835b6.ba99ff', 'd017_fnzFREbWDW2upn_']
])(
  'packs the colour bytes in %s without changing either mode',
  (legacy, compact) => {
    const decoded = decodePreset(legacy);
    expect(decoded).toBeDefined();
    expect(encodePreset(decoded!.selection)).toBe(compact);
    expect(decodePreset(compact)).toEqual(decoded);
    expect(parsePreset('--preset ' + compact)).toEqual(decoded);
  }
);

it.each([
  undefined,
  null,
  ['d000'],
  '',
  'd00',
  'd0000',
  'bT19',
  'dT%9',
  'd005',
  'd005_w',
  'd005_wq',
  'd005_wo=',
  'd005_wo.abcd',
  'd017_wo',
  'd000_wo',
  'd012____AAAA',
  'd017_fnzFREbWDW2upn_A',
  'd01A',
  'd1b6',
  'd0Om',
  'd6OO',
  'dY64',
  'dzzz',
  'e000',
  'e0000',
  'ezzzz',
  'e000!',
  'e0PZY', // Unused code font.
  'e1eIC', // Unused reading width.
  'e6bAm', // Unused density.
  'eHb84', // Above the last menu style.
  'd000.123.fff',
  'd012',
  'd012.123',
  'd012.fff.fff',
  'd012.123.222',
  'd012.123.nope',
  'd012._?.fff',
  'd012._' + btoa('oklch(45%\n50% -95deg)').replace(/=+$/, '') + '.fff',
  'd012._' +
    btoa('oklch(45%' + ' '.repeat(256) + '50% -95deg)').replace(/=+$/, '') +
    '.fff',
  'd012._' + 'x'.repeat(1024) + '.fff'
])('rejects unknown, damaged or low-contrast presets: %o', (value) => {
  expect(decodePreset(value)).toBeUndefined();
});

it('refuses ambiguous links and unrelated commands', () => {
  expect(
    parsePreset('https://duxt.app/create?preset=dT19&preset=d000')
  ).toBeUndefined();
  expect(parsePreset('https://[broken')).toBeUndefined();
  expect(parsePreset('--preset dT19 --other')).toBeUndefined();
});
