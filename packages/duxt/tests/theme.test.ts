import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Nuxt } from '@nuxt/schema';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  parseThemeColor,
  readableOn,
  themeContrast
} from '../app/lib/theme-color';
import {
  type DuxtTheme,
  type ThemeBase,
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
  themeReadingWidths,
  themeTokens
} from '../app/lib/theme-presets';
import { readDuxtBuildConfig } from '../build/config/duxt-app-config';
import {
  accentWarnings,
  resolveTheme,
  setupTheme,
  themeCss
} from '../build/config/theme';

const layerDir = fileURLToPath(new URL('..', import.meta.url));
const css = readFileSync(join(layerDir, 'app/assets/css/duxt.css'), 'utf8');
const temporary: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of temporary.splice(0)) rmSync(dir, { recursive: true });
});

describe('the catalogue', () => {
  it('falls back to the defaults it names', () => {
    expect(themeTokens({})).toEqual(themeTokens(themeDefaults));
    expect(themeFontPair(undefined)).toEqual({
      body: themeDefaults.font,
      heading: themeDefaults.font
    });
    // `duxt.css` holds their look, so a site without a theme gets no file.
    expect(themeCss(themeDefaults)).toBeUndefined();
  });

  it('offers the approved names', () => {
    expect(Object.keys(themeBases)).toEqual([
      'neutral',
      'zinc',
      'stone',
      'slate',
      'gray'
    ]);
    expect(Object.keys(themeAccents)).toEqual([
      'red',
      'rose',
      'orange',
      'green',
      'blue',
      'yellow',
      'violet'
    ]);
    expect(Object.keys(themeRadii)).toEqual(['none', 'sm', 'md', 'lg']);
    expect(Object.keys(themeFonts)).toEqual(['system', 'inter', 'geist']);
    expect(Object.keys(themeCodeFonts)).toEqual([
      'system',
      'geist-mono',
      'jetbrains-mono'
    ]);
    expect(Object.keys(themeReadingWidths)).toEqual([
      'narrow',
      'normal',
      'wide'
    ]);
    expect(Object.keys(themeDensities)).toEqual([
      'compact',
      'normal',
      'relaxed'
    ]);
    expect(Object.keys(themeActiveItems)).toEqual(['bar', 'background']);
    expect(Object.keys(themeCodes)).toEqual([
      'github',
      'github-default',
      'github-high-contrast'
    ]);
  });

  it('changes nothing with the default of every key', () => {
    for (const theme of [
      {},
      {
        base: 'neutral',
        radius: 'md',
        font: 'system',
        code: 'github'
      } as const,
      { font: {} }
    ])
      expect(themeTokens(theme)).toEqual({ light: {}, dark: {} });
  });

  it('sets the same tokens in both modes, comparison fill aside', () => {
    for (const base of Object.keys(themeBases) as ThemeBase[]) {
      const { light, dark } = themeTokens({ base, accent: 'blue' });
      const { 'duxt-comparison-fill': _, ...rest } = dark;
      expect(Object.keys(rest)).toEqual(Object.keys(light));
    }
  });

  it('keeps an accent out of the hover surface', () => {
    const plain = themeTokens({ base: 'zinc' });
    const accented = themeTokens({ base: 'zinc', accent: 'violet' });
    for (const mode of ['light', 'dark'] as const) {
      const changed = Object.keys(accented[mode]).filter(
        (name) => accented[mode][name] !== plain[mode][name]
      );
      expect(changed.sort()).toEqual(
        [
          ...(mode === 'dark' ? ['duxt-comparison-fill'] : []),
          'primary',
          'primary-foreground',
          'ring'
        ].sort()
      );
    }
  });

  it('falls back to the stack Tailwind uses by default', () => {
    const theme = readFileSync(
      createRequire(import.meta.url).resolve('tailwindcss/theme.css'),
      'utf8'
    );
    const stack = /--font-sans:\s*([^;]+);/.exec(theme)![1]!;
    expect(themeFonts.system.stack).toBe(stack.replaceAll(/\s+/g, ' '));
  });
});

describe('colours', () => {
  it.each([
    ['#6a737d', '#171717', 3.72],
    ['#e36209', '#fff', 3.49],
    ['oklch(0 0 0)', 'oklch(100% 0 0)', 21]
  ])('measures %s on %s', (one, other, ratio) => {
    expect(themeContrast(one, other)).toBeCloseTo(ratio, 1);
    expect(themeContrast(other, one)).toBeCloseTo(ratio, 1);
  });

  it('reads both notations alike', () => {
    const hex = parseThemeColor('#4f46e5')!;
    const oklch = parseThemeColor('OKLCH(51.06% .2301 276.97deg)')!;
    for (const [at, channel] of hex.entries())
      expect(oklch[at]).toBeCloseTo(channel, 2);
  });

  // One colour, #3665e4, in every way CSS Color 4 can write it out. Chromium
  // draws each of them as that colour.
  it.each([
    'oklch(0.55 0.2 265)',
    'oklch(55% 50% 265)',
    'oklch(0.55 0.2 -95deg)',
    'oklch(+0.55 +0.2 +265)',
    'oklch(5.5e-1 2E-1 2.65e+2deg)',
    'oklch(.55 .2 625)',
    'oklch(0.55 0.2 294.4444grad)',
    'oklch(0.55 0.2 4.6251rad)',
    'oklch(0.55 0.2 -0.26389TURN)',
    'oklch(55%50%265)',
    'oklch(.55.2-95deg)',
    'oklch(0.55 0.2 265 / 1)',
    'oklch(0.55 0.2 265/100%)',
    'OkLCH(\t0.55\n0.2\r\f265 )',
    ' #3665e4\n',
    '#3665E4',
    '#3665e4ff'
  ])('reads %j', (value) => {
    const expected = parseThemeColor('#3665e4')!;
    for (const [at, channel] of parseThemeColor(value)!.entries())
      expect(channel).toBeCloseTo(expected[at]!, 2);
    expect(themeContrast(value, '#fff')).toBeCloseTo(5.07, 1);
    expect(readableOn(value)).toBe('oklch(1 0 0)');
  });

  it.each([
    ['#abc', '#aabbcc'],
    ['#abcf', '#aabbcc'],
    ['oklch(none none none)', '#000'],
    ['oklch(0.55 0 none)', 'oklch(0.55 -0.2 90)'],
    ['oklch(0.55 0.2 none)', 'oklch(0.55 0.2 0)'],
    // CSS keeps a lightness inside its range instead of refusing it.
    ['oklch(120% 0 0)', '#fff'],
    ['oklch(-0.2 0 0)', '#000']
  ])('reads %s as %s', (one, other) => {
    const expected = parseThemeColor(other)!;
    for (const [at, channel] of parseThemeColor(one)!.entries())
      expect(channel).toBeCloseTo(expected[at]!, 4);
  });

  it.each([
    // Whitespace to JavaScript, but not to CSS.
    'oklch(55%\u00A00.2 265)',
    'oklch(55%\u000B0.2 265)',
    'oklch(55%\u20090.2 265)',
    '\u00A0#3665e4',
    '#3665e4\uFEFF',
    // Not in the grammar.
    'oklch(0.55, 0.2, 265)',
    'oklch (0.55 0.2 265)',
    'oklch(0.55 0.2)',
    'oklch(0.55 265)',
    'oklch(0.550.2265)',
    'oklch(0.55 0.2 265 1)',
    'oklch(0.55 0.2 265 /)',
    'oklch(0.55 / 0.2 265)',
    'oklch(0.55 0.2 265%)',
    'oklch(0.55 0.2 265px)',
    'oklch(0.55deg 0.2 265)',
    'oklch(0.55 0.2deg 265)',
    'oklch(0.55 0.2 265constructor)',
    'oklch(0.55 2. 265)',
    'oklch(1e 0.2 265)',
    'oklch(0.55 0.2 - 95deg)',
    'oklch(0.55 0.2 --95)',
    'oklch(0.55 0.2 nonedeg)',
    'oklch()',
    '#ab',
    '#abcde',
    '#abcdef0',
    '#abcdef000',
    '#abcdeg',
    '3665e4',
    // CSS closes it at the end of a file; in the stylesheet it would not end.
    'oklch(0.55 0.2 265',
    '#fff;',
    // A colour the page would show through.
    '#fffe',
    '#ffffff80',
    'oklch(0.55 0.2 265 / 99%)',
    'oklch(0.55 0.2 265 / none)',
    // Nothing to measure.
    'oklch(calc(0.5) 0.2 265)',
    'oklch(from red l c h)',
    'oklch(0.55 1e999 265)',
    'oklch(0.55 0.2 265 / 1e999)',
    // Finite as written, but not as sRGB: NaN in one, an infinity in the other.
    'oklch(.5 1e150 100)',
    'oklch(0.5 1e103 265)',
    'red'
  ])('refuses %j', (value) => {
    expect(parseThemeColor(value)).toBeUndefined();
  });

  it('always finds a readable foreground', () => {
    for (let red = 0; red < 256; red += 15)
      for (let green = 0; green < 256; green += 15)
        for (let blue = 0; blue < 256; blue += 15) {
          const color = `#${[red, green, blue].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
          expect(themeContrast(readableOn(color), color)).toBeGreaterThan(4.5);
        }
  });
});

describe('resolveTheme', () => {
  it.each([
    undefined,
    {},
    { base: undefined, accent: undefined },
    { base: 'slate', accent: 'rose', radius: 'none', font: 'geist' },
    { font: { heading: 'inter' }, code: 'github-high-contrast' },
    { accent: { light: '#ABC', dark: 'oklch(0.7 0.18 265)' } },
    { accent: { light: 'oklch(55% 50% 265)', dark: 'oklch(0.7 0.1 -95deg)' } }
  ])('accepts %j', (theme) => {
    expect(resolveTheme(theme)).toEqual(theme ?? {});
  });

  it.each([
    ['zinc', 'duxt.theme', "'zinc'"],
    [null, 'duxt.theme', 'null'],
    [['zinc'], 'duxt.theme', "[ 'zinc' ]"],
    [{ fonts: 'inter' }, 'duxt.theme.fonts', "'inter'", 'base, accent, radius'],
    [{ base: 'mauve' }, 'duxt.theme.base', "'mauve'", 'neutral, zinc, stone'],
    [{ base: 'toString' }, 'duxt.theme.base', "'toString'"],
    [{ base: null }, 'duxt.theme.base', 'null'],
    [{ accent: 'pink' }, 'duxt.theme.accent', "'pink'", 'red, rose, orange'],
    [{ accent: 'constructor' }, 'duxt.theme.accent', "'constructor'"],
    [
      { accent: '#4f46e5' },
      'duxt.theme.accent',
      "'#4f46e5'",
      '{ light, dark }'
    ],
    [{ accent: 3 }, 'duxt.theme.accent', '3'],
    [{ accent: { light: '#fff' } }, 'duxt.theme.accent.dark', 'undefined'],
    [
      { accent: { light: '#fffe', dark: '#fff' } },
      'duxt.theme.accent.light',
      "'#fffe'"
    ],
    [
      { accent: { light: '#fff', dark: 'red' } },
      'duxt.theme.accent.dark',
      "'red'"
    ],
    [
      { accent: { light: '#fff', dark: 'oklch(0.7 0.1 20 / 50%)' } },
      'duxt.theme.accent.dark',
      "'oklch(0.7 0.1 20 / 50%)'"
    ],
    [
      { accent: { light: 'oklch(55%\u00A00.2 265)', dark: '#fff' } },
      'duxt.theme.accent.light',
      "'oklch(55%\u00A00.2 265)'"
    ],
    [
      { accent: { light: '#fff;}body{color:red', dark: '#fff' } },
      'duxt.theme.accent.light',
      "'#fff;}body{color:red'"
    ],
    [
      { accent: { light: '#fff', dark: '#000', hover: '#111' } },
      'duxt.theme.accent.hover',
      "'#111'"
    ],
    [{ radius: '1rem' }, 'duxt.theme.radius', "'1rem'", 'none, sm, md, lg'],
    [{ radius: 0 }, 'duxt.theme.radius', '0'],
    [
      { codeFont: 'inter' },
      'duxt.theme.codeFont',
      "'inter'",
      'geist-mono, jetbrains-mono'
    ],
    [
      { readingWidth: 'full' },
      'duxt.theme.readingWidth',
      "'full'",
      'narrow, normal, wide'
    ],
    [{ density: -1 }, 'duxt.theme.density', '-1', 'compact, normal, relaxed'],
    [
      { activeItem: 'none' },
      'duxt.theme.activeItem',
      "'none'",
      'bar, background'
    ],
    [{ font: 'roboto' }, 'duxt.theme.font', "'roboto'", 'system, inter, geist'],
    [{ font: { body: 'x' } }, 'duxt.theme.font.body', "'x'", 'system, inter'],
    [{ font: { title: 'inter' } }, 'duxt.theme.font.title', "'inter'"],
    [{ code: 'nord' }, 'duxt.theme.code', "'nord'", 'github, github-default'],
    [{ code: { light: 'nord' } }, 'duxt.theme.code', "{ light: 'nord' }"]
  ])('refuses %j', (theme, key, value, allowed = '') => {
    let message = '';
    try {
      resolveTheme(theme);
    } catch (error) {
      ({ message } = error as Error);
    }
    expect(message).toContain(`duxt: ${key} has the invalid value ${value}. `);
    expect(message).toContain(allowed);
  });
});

describe('a custom accent', () => {
  it('is quiet where every pair reaches AA', () => {
    expect(
      accentWarnings({ accent: { light: '#4f46e5', dark: '#a5b4fc' } })
    ).toEqual([]);
  });

  it('names each pair below AA with its ratio', () => {
    expect(
      accentWarnings({ accent: { light: '#facc15', dark: '#1e3a8a' } })
    ).toEqual([
      expect.stringMatching(
        /accent\.light: --primary on --background has a contrast of 1\.5\d:1/
      ),
      expect.stringMatching(
        /accent\.light: --primary on --card has a contrast of 1\.5\d:1/
      ),
      expect.stringMatching(
        /accent\.dark: --primary on --background has a contrast of 1\.9\d:1/
      ),
      expect.stringMatching(
        /accent\.dark: --primary on --card has a contrast of 1\.7\d:1/
      )
    ]);
  });

  it('measures on the chosen base, and on the one in duxt.css without it', () => {
    const accent = { light: '#4f46e5', dark: '#7a7a7a' };
    const ratios = (theme: DuxtTheme) =>
      accentWarnings(theme).map((line) => /([\d.]+):1,/.exec(line)![1]);
    const surface = (selector: string, name: string) =>
      new RegExp(`--${name}: var\\(--duxt-preset-${name}, ([^)]+\\))\\)`).exec(
        css.slice(css.indexOf(selector))
      )![1]!;
    const shown = (color: string) =>
      String(Math.floor(themeContrast(accent.dark, color) * 100) / 100);

    expect(ratios({ accent })).toEqual([shown(surface('  .dark {', 'card'))]);
    expect(ratios({ accent, base: 'zinc' })).toEqual([
      shown(themeBases.zinc.dark.card!)
    ]);
    expect(
      themeContrast(accent.dark, surface('  .dark {', 'background'))
    ).toBeGreaterThanOrEqual(4.5);
  });
});

describe('themeCss', () => {
  const all: DuxtTheme = {
    base: 'zinc',
    accent: 'violet',
    radius: 'none',
    font: { body: 'inter', heading: 'geist' },
    codeFont: 'jetbrains-mono',
    readingWidth: 'narrow',
    density: 'compact',
    activeItem: 'background',
    code: 'github-default'
  };

  it('is not written while nothing is set', () => {
    expect(themeCss({})).toBeUndefined();
  });

  it('never sets a token duxt.css declares, and is read for each other one', () => {
    const names = [...themeCss(all)!.matchAll(/^ {4}--([\w-]+): /gm)].map(
      ([, name]) => name!
    );
    expect(names.length).toBeGreaterThan(40);
    for (const name of names) {
      const token = name.replace(/^duxt-preset-/, '');
      expect(css.includes(`\n    --${token}: `), name).toBe(token !== name);
      if (token !== name)
        expect(
          css.replaceAll(/\s+/g, ' ').includes(`--${token}: var( --${name},`) ||
            css.includes(`--${token}: var(--${name},`),
          name
        ).toBe(true);
    }
  });

  it('stays in a cascade layer behind the ones Tailwind names', () => {
    const [order, layer, rest] = themeCss(all)!.split('\n\n@layer {\n');
    expect(order).toBe('@layer theme, base, components, utilities;');
    expect(layer).toMatch(/^ {2}:root \{/);
    expect(rest).toBeUndefined();
  });
});

describe('setupTheme', () => {
  type Highlight = false | { theme?: unknown };
  const layer = (cwd: string, highlight?: Highlight) => ({
    cwd,
    config: { content: { build: { markdown: { highlight } } } }
  });
  const github = { default: 'github-light', dark: 'github-dark' };

  async function run(
    theme: unknown,
    { written, merged }: { written?: Highlight[]; merged?: Highlight } = {}
  ) {
    const site = mkdtempSync(join(tmpdir(), 'duxt-theme-'));
    temporary.push(site);
    const highlight = merged ?? { theme: github };
    const nuxt = {
      options: {
        buildDir: '/site/.nuxt',
        css: ['site.css'],
        build: {
          templates: [] as { filename: string; getContents: () => string }[]
        },
        content: { build: { markdown: { highlight } } },
        _layers: [
          ...(written ?? [undefined]).map((entry) => layer(site, entry)),
          layer(layerDir, { theme: github })
        ]
      },
      hook: vi.fn()
    };
    await setupTheme(nuxt as unknown as Nuxt, layerDir, theme);
    const template = (name: string) =>
      nuxt.options.build.templates
        .find(({ filename }) => filename === name)
        ?.getContents();
    const publish = (publicDir: string) => {
      for (const [name, hook] of nuxt.hook.mock.calls)
        if (name === 'nitro:build:public-assets')
          hook({ options: { output: { publicDir } } });
    };
    return { css: nuxt.options.css, highlight, template, publish };
  }

  it('leaves a site without a theme as it was', async () => {
    const { css: files, highlight, template } = await run(undefined);
    expect(files).toEqual(['site.css']);
    expect(highlight).toEqual({ theme: github });
    expect(template('duxt-theme.css')).toBeUndefined();
    expect(template('duxt-code-themes.mjs')).toContain('github-light.mjs');
  });

  it.each([
    ['inter', ['inter']],
    [{ heading: 'geist' }, ['geist']],
    [{ body: 'geist', heading: 'inter' }, ['geist', 'inter']]
  ])('bundles the files of %j only', async (font, families) => {
    const files = (await run({ font })).css.slice(1, -1);
    expect(files).toHaveLength(families.length * 2);
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      expect(families.some((name) => file.includes(`/${name}/`))).toBe(true);
      expect(text).toContain('@font-face');
      expect(text).not.toMatch(/https?:/);
    }
  });

  it.each(['geist-mono', 'jetbrains-mono'] as const)(
    'loads only %s for code and keeps the selected syntax',
    async (codeFont) => {
      const dir = mkdtempSync(join(tmpdir(), 'duxt-mono-'));
      temporary.push(dir);
      const site = await run({ codeFont, code: 'github-high-contrast' });
      const files = site.css.slice(1, -1);
      expect(files).toHaveLength(2);
      for (const file of files) {
        expect(file).toContain(`/${codeFont}/`);
        expect(readFileSync(file, 'utf8')).toContain('@font-face');
      }
      expect(site.template('duxt-theme.css')).toContain(
        `--font-mono: ${themeCodeFonts[codeFont].stack};`
      );
      expect(site.template('duxt-theme.css')).not.toContain('--font-sans:');
      expect(site.template('duxt-code-themes.mjs')).toContain(
        'github-dark-high-contrast.mjs'
      );
      site.publish(dir);
      expect(readdirSync(join(dir, '_fonts'))).toEqual([codeFont]);
      expect(
        readFileSync(join(dir, '_fonts', codeFont, 'LICENSE.txt'), 'utf8')
      ).toContain('SIL OPEN FONT LICENSE');
    }
  );

  it('publishes the licence of each bundled font', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'duxt-theme-public-'));
    temporary.push(dir);
    (await run({ font: 'system' })).publish(dir);
    expect(readdirSync(dir)).toEqual([]);
    (await run({ font: { body: 'geist' } })).publish(dir);
    expect(readdirSync(join(dir, '_fonts'))).toEqual(['geist']);
    const text = readFileSync(join(dir, '_fonts/geist/LICENSE.txt'), 'utf8');
    expect(text).toContain('The Geist Project Authors');
    expect(text).toContain('SIL OPEN FONT LICENSE Version 1.1');
  });

  it.each([...Object.entries(themeFonts), ...Object.entries(themeCodeFonts)])(
    '%s names its family',
    (_, font) => {
      const require_ = createRequire(join(layerDir, 'package.json'));
      for (const file of font.files) {
        const family = /font-family: ('[^']+')/.exec(
          readFileSync(require_.resolve(file), 'utf8')
        )![1]!;
        expect(font.stack.startsWith(`${family}, `)).toBe(true);
      }
    }
  );

  /** A face that claims such a letter would replace the reader's font for it. */
  it.each(Object.entries(themeFonts))(
    '%s leaves scripts it cannot write to the system font',
    (_, font) => {
      expect(font.stack.endsWith(themeFonts.system.stack)).toBe(true);
      const require_ = createRequire(join(layerDir, 'package.json'));
      for (const file of font.files) {
        const text = readFileSync(require_.resolve(file), 'utf8');
        const ranges = [...text.matchAll(/unicode-range: ([^;]+);/g)];
        // A face without a range claims every letter.
        expect(ranges).toHaveLength(text.split('@font-face').length - 1);
        const claimed = (letter: string) =>
          ranges
            .flatMap(([, list]) => list!.split(','))
            .some((range) => {
              const [from, to = from] = range
                .trim()
                .replace('U+', '')
                .split('-')
                .map((point) => parseInt(point, 16));
              const point = letter.codePointAt(0)!;
              return point >= from! && point <= to!;
            });
        expect(claimed('a')).toBe(true);
        expect([...'اשあア漢한कก'].filter(claimed)).toEqual([]);
      }
    }
  );

  it('gives fences and runtime code the same pair', async () => {
    const { highlight, template } = await run({ code: 'github-default' });
    expect(highlight).toEqual({
      theme: { default: 'github-light-default', dark: 'github-dark-default' }
    });
    const module = template('duxt-code-themes.mjs')!;
    expect(module.match(/shiki\/themes\/[\w-]+/g)).toEqual([
      'shiki/themes/github-light-default',
      'shiki/themes/github-dark-default'
    ]);
    expect(module).toContain(
      '{"light":"github-light-default","dark":"github-dark-default"}'
    );
    expect(template('duxt-theme.css')).toContain(
      '--duxt-preset-duxt-cm-key: #116329;'
    );
  });

  /** The pair each of the three highlighters got, the editor's by its string colour. */
  async function pair(...options: Parameters<typeof run>) {
    const { highlight, template } = await run(...options);
    const editor = template('duxt-theme.css') ?? '';
    return {
      fences: highlight && highlight.theme,
      runtime: /names = (.*);/.exec(template('duxt-code-themes.mjs')!)![1],
      files: template('duxt-code-themes.mjs')!.match(/(?<=themes\/)[\w-]+/g),
      editor: [...editor.matchAll(/duxt-cm-string: (#\w+);/gi)].map(
        ([, color]) => color!.toLowerCase()
      )
    };
  }

  it('gives all three a highlight theme from a nuxt.config.ts', async () => {
    const contrast = {
      default: 'github-light-high-contrast',
      dark: 'github-dark-high-contrast'
    };
    expect(
      await pair(
        { code: 'github-default' },
        { written: [{ theme: contrast }], merged: { theme: contrast } }
      )
    ).toEqual({
      fences: contrast,
      runtime: `{"light":"${contrast.default}","dark":"${contrast.dark}"}`,
      files: [contrast.default, contrast.dark],
      editor: ['#032563', '#addcff']
    });

    // Even one that repeats the default pair.
    expect(
      await pair({ code: 'github-default' }, { written: [{ theme: github }] })
    ).toEqual({
      fences: github,
      runtime: '{"light":"github-light","dark":"github-dark"}',
      files: ['github-light', 'github-dark'],
      editor: ['#032f62', '#9ecbff']
    });
  });

  it.each(['github-default', 'github-high-contrast'] as const)(
    'reads the editor colours of %s off its Shiki themes',
    async (code) => {
      const { light, dark } = themeCodes[code].shiki;
      const theme = { default: light, dark };
      const { template } = await run(
        { code: 'github' },
        { written: [{ theme }], merged: { theme } }
      );
      const tokens = [
        ...template('duxt-theme.css')!.matchAll(/(duxt-cm-\w+): (#\w+);/g)
      ].map(([, name, color]) => [name, color!.toLowerCase()]);
      expect(Object.fromEntries(tokens.slice(0, 5))).toEqual(
        themeCodes[code].editor.light
      );
      expect(Object.fromEntries(tokens.slice(5))).toEqual(
        themeCodes[code].editor.dark
      );
    }
  );

  it('draws one highlight theme in both modes', async () => {
    expect(
      await pair(
        { code: 'github-default' },
        { written: [{ theme: 'nord' }], merged: { theme: 'nord' } }
      )
    ).toEqual({
      fences: 'nord',
      runtime: '{"light":"nord","dark":"nord"}',
      files: ['nord'],
      editor: ['#a3be8c', '#a3be8c']
    });
  });

  it('fills the mode a highlight theme leaves out', async () => {
    expect(
      await pair(
        { code: 'github-default' },
        {
          written: [{ theme: { dark: 'nord' } }],
          merged: { theme: { ...github, dark: 'nord' } }
        }
      )
    ).toEqual({
      fences: { default: 'github-light-default', dark: 'nord' },
      runtime: '{"light":"github-light-default","dark":"nord"}',
      files: ['github-light-default', 'nord'],
      editor: ['#0a3069', '#a3be8c']
    });

    // `light` is the class of a light page, so Content prefers it to `default`.
    expect(
      await pair(
        { code: 'github' },
        {
          written: [{ theme: { light: 'nord' } }],
          merged: { theme: { ...github, light: 'nord' } }
        }
      )
    ).toEqual({
      fences: { ...github, light: 'nord' },
      runtime: '{"light":"nord","dark":"github-dark"}',
      files: ['nord', 'github-dark'],
      editor: ['#a3be8c', '#9ecbff']
    });
  });

  it('takes a highlight theme the site describes itself', async () => {
    const dark = {
      type: 'dark',
      fg: '#eeeeee',
      bg: '#111111',
      settings: [
        { settings: { foreground: '#eeeeee', background: '#111111' } },
        { scope: ['string'], settings: { foreground: '#abcdef' } }
      ]
    };
    const { runtime, files, editor } = await pair(
      { code: 'github-default' },
      { written: [{ theme: { dark } }], merged: { theme: { ...github, dark } } }
    );
    expect(runtime).toBe('{"light":"github-light-default","dark":"duxt-dark"}');
    expect(files).toEqual(['github-light-default']);
    expect(editor).toEqual(['#0a3069', '#abcdef']);
  });

  it('refuses a highlight theme Shiki does not have', async () => {
    const theme = { ...github, dark: 'nordd' };
    await expect(
      run(
        { code: 'github' },
        { written: [{ theme: { dark: 'nordd' } }], merged: { theme } }
      )
    ).rejects.toThrow(/highlight\.theme has the invalid value 'nordd'/);
  });

  it('keeps the preset where nothing replaces it', async () => {
    const preset = {
      runtime: '{"light":"github-light-default","dark":"github-dark-default"}',
      files: ['github-light-default', 'github-dark-default'],
      editor: ['#0a3069', '#a5d6ff']
    };
    // A site without highlighted fences still has runtime code and an editor.
    expect(
      await pair(
        { code: 'github-default' },
        { written: [false], merged: false }
      )
    ).toEqual({ fences: false, ...preset });
    expect(
      await pair(
        { code: 'github-default' },
        { written: [{}], merged: { theme: github } }
      )
    ).toEqual({
      fences: { default: 'github-light-default', dark: 'github-dark-default' },
      ...preset
    });
  });

  it('leaves the other two alone without a code preset', async () => {
    expect(
      await pair({ base: 'zinc' }, { written: [{}], merged: { theme: 'nord' } })
    ).toEqual({
      fences: 'nord',
      runtime: '{"light":"github-light","dark":"github-dark"}',
      files: ['github-light', 'github-dark'],
      editor: []
    });
  });

  it('warns about a custom accent and still builds it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { template } = await run({
      accent: { light: '#facc15', dark: '#a5b4fc' }
    });
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[0]![0]).toMatch(
      /^\[duxt\] duxt\.theme\.accent\.light: --primary on --background/
    );
    expect(template('duxt-theme.css')).toContain(
      '--duxt-preset-primary: #facc15;'
    );
  });
});

it('merges layers by key and replaces each choice whole', () => {
  const [site, base] = ['site', 'base'].map((name) => {
    const dir = mkdtempSync(join(tmpdir(), `duxt-theme-${name}-`));
    temporary.push(dir);
    mkdirSync(join(dir, 'app'));
    return dir;
  }) as [string, string];
  const write = (dir: string, theme: object) =>
    writeFileSync(
      join(dir, 'app/app.config.ts'),
      `export default defineAppConfig({ duxt: { theme: ${JSON.stringify(theme)} } });\n`
    );
  write(base, {
    base: 'stone',
    radius: 'lg',
    accent: { light: '#111', dark: '#eee' }
  });
  write(site, { base: 'zinc', accent: { light: '#222' } });

  expect(readDuxtBuildConfig([site, base])?.theme).toEqual({
    base: 'zinc',
    radius: 'lg',
    accent: { light: '#222' }
  });
});
