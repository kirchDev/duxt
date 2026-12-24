import {
  mkdirSync,
  mkdtempSync,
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
  themeBases,
  themeCodes,
  themeFonts,
  themeRadii,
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
    { accent: { light: '#ABC', dark: 'oklch(0.7 0.18 265)' } }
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
      { accent: { light: '#ffff', dark: '#fff' } },
      'duxt.theme.accent.light',
      "'#ffff'"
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
      { accent: { light: '#fff', dark: 'oklch(70 0.1 20)' } },
      'duxt.theme.accent.dark',
      "'oklch(70 0.1 20)'"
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

  function run(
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
    setupTheme(nuxt as unknown as Nuxt, layerDir, theme);
    const template = (name: string) =>
      nuxt.options.build.templates
        .find(({ filename }) => filename === name)
        ?.getContents();
    return { css: nuxt.options.css, highlight, template };
  }

  it('leaves a site without a theme as it was', () => {
    const { css: files, highlight, template } = run(undefined);
    expect(files).toEqual(['site.css']);
    expect(highlight).toEqual({ theme: github });
    expect(template('duxt-theme.css')).toBeUndefined();
    expect(template('duxt-code-themes.mjs')).toContain('github-light.mjs');
  });

  it.each([
    ['inter', ['inter']],
    [{ heading: 'geist' }, ['geist']],
    [{ body: 'geist', heading: 'inter' }, ['geist', 'inter']]
  ])('bundles the files of %j only', (font, families) => {
    const files = run({ font }).css.slice(1, -1);
    expect(files).toHaveLength(families.length * 2);
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      expect(families.some((name) => file.includes(`/${name}/`))).toBe(true);
      expect(text).toContain('@font-face');
      expect(text).not.toMatch(/https?:/);
    }
  });

  it.each(Object.entries(themeFonts))('%s names its family', (_, font) => {
    const require_ = createRequire(join(layerDir, 'package.json'));
    for (const file of font.files) {
      const family = /font-family: ('[^']+')/.exec(
        readFileSync(require_.resolve(file), 'utf8')
      )![1]!;
      expect(font.stack.startsWith(`${family}, `)).toBe(true);
    }
  });

  it('gives fences and runtime code the same pair', () => {
    const { highlight, template } = run({ code: 'github-default' });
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

  it('leaves a highlight theme from a nuxt.config.ts alone', () => {
    expect(
      run(
        { code: 'github-default' },
        { written: [{ theme: 'nord' }], merged: { theme: 'nord' } }
      ).highlight
    ).toEqual({ theme: 'nord' });

    // Even one that repeats the default pair, or names one mode only.
    expect(
      run({ code: 'github-default' }, { written: [{ theme: github }] })
        .highlight
    ).toEqual({ theme: github });
    expect(
      run(
        { code: 'github-default' },
        {
          written: [{ theme: { dark: 'nord' } }],
          merged: { theme: { ...github, dark: 'nord' } }
        }
      ).highlight
    ).toEqual({ theme: { default: 'github-light-default', dark: 'nord' } });
    expect(
      run({ code: 'github-default' }, { written: [false], merged: false })
        .highlight
    ).toBe(false);
  });

  it('warns about a custom accent and still builds it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { template } = run({ accent: { light: '#facc15', dark: '#a5b4fc' } });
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
