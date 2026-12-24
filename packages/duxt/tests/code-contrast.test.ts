import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundledThemes, type BundledTheme } from 'shiki/themes';
import { describe, expect, it } from 'vitest';
import { themeContrast } from '../app/lib/theme-color';
import {
  type ThemeBase,
  type ThemeCode,
  themeBases,
  themeCodes
} from '../app/lib/theme-presets';

/**
 * The code colours on the card a fence stands on, for every pair a site can
 * choose and every base colour. They come from the Shiki themes themselves, so
 * an update that changes one is measured too.
 */
const css = readFileSync(
  fileURLToPath(new URL('../app/assets/css/duxt.css', import.meta.url)),
  'utf8'
);

const MODES = ['light', 'dark'] as const;
type Mode = (typeof MODES)[number];

const AA = 4.5;

/**
 * Below AA on purpose: the default pair is today's look and stays as it is.
 * Every colour it misses with is listed, so another one still fails.
 */
const EXCEPTIONS: Partial<Record<ThemeCode, Record<Mode, string[]>>> = {
  github: { light: ['#e36209'], dark: ['#6a737d'] }
};

/** `--card` of a base: the preset's, or the one in `duxt.css`. */
function card(base: ThemeBase, mode: Mode) {
  const block = css
    .slice(css.indexOf(mode === 'light' ? '  :root {' : '  .dark {'))
    .match(/--card: var\(--duxt-preset-card, (oklch\([^)]*\))\)/);
  return themeBases[base][mode].card ?? block![1]!;
}

interface Rule {
  scope?: string | string[];
  settings?: { foreground?: string };
}

const themes = new Map(
  await Promise.all(
    Object.values(themeCodes)
      .flatMap(({ shiki }) => [shiki.light, shiki.dark])
      .map(async (name) => {
        const theme = (await bundledThemes[name as BundledTheme]()).default;
        const rules = (theme.tokenColors ?? theme.settings ?? []) as Rule[];
        return [
          name,
          {
            rules,
            text: theme.fg ?? theme.colors?.['editor.foreground']
          }
        ] as const;
      })
  )
);

const scopes = (rule: Rule) =>
  [rule.scope ?? []]
    .flat()
    .flatMap((scope) => scope.split(',').map((name) => name.trim()));

/** The colour of a scope, or of the nearest parent the theme names. */
function colorOf(rules: Rule[], scope: string): string | undefined {
  for (let name = scope; name; name = name.replace(/\.?[^.]+$/, '')) {
    const rule = rules.findLast((entry) => scopes(entry).includes(name));
    if (rule?.settings?.foreground) return rule.settings.foreground;
  }
  return undefined;
}

const grammars = (() => {
  const shiki = createRequire(createRequire(import.meta.url).resolve('shiki'));
  const dir = dirname(shiki.resolve('@shikijs/langs/typescript'));
  return new Map(
    readdirSync(dir)
      .filter((file) => file.endsWith('.mjs'))
      .map((file) => [file, readFileSync(join(dir, file), 'utf8')])
  );
})();

/**
 * Scopes that never colour a visible character, with the grammars that use
 * them. Their rules colour text for a background of their own, which Shiki does
 * not draw. MDX gives one to the spaces that end a line.
 */
const UNSEEN: Record<string, string[]> = {
  'carriage-return': ['mdx.mjs'],
  'markup.ignored': [],
  'markup.untracked': []
};

const visible = (rule: Rule) =>
  !scopes(rule).length ||
  scopes(rule).some((scope) => !Object.hasOwn(UNSEEN, scope));

it.each(Object.entries(UNSEEN))('%s colours no text', (scope, users) => {
  expect(grammars.size).toBeGreaterThan(200);
  // A theme matches a scope from its start, never the end of a longer one.
  const names = new RegExp(`[" ]${scope.replaceAll('.', '\\.')}[." \\\\]`);
  expect(
    [...grammars].filter(([, text]) => names.test(text)).map(([file]) => file)
  ).toEqual(users);
});

describe.each(
  (Object.keys(themeCodes) as ThemeCode[]).flatMap((code) =>
    MODES.map((mode) => ({ code, mode, name: themeCodes[code].shiki[mode] }))
  )
)('$code in $mode', ({ code, mode, name }) => {
  const { rules, text } = themes.get(name)!;
  const colors = [
    ...new Set([
      text!,
      ...rules
        .filter(visible)
        .flatMap((rule) => rule.settings?.foreground ?? [])
    ])
  ].map((color) => color.toLowerCase());

  it.each(Object.keys(themeBases) as ThemeBase[])(
    'reaches AA on the card of %s',
    (base) => {
      expect(colors.length).toBeGreaterThan(5);
      const misses = colors.filter(
        (color) => themeContrast(color, card(base, mode)) < AA
      );
      expect(misses).toEqual(EXCEPTIONS[code]?.[mode] ?? []);
    }
  );

  it('gives the editor the colours of the fences', () => {
    const expected = {
      key: colorOf(rules, 'support.type.property-name.json'),
      string: colorOf(rules, 'string.quoted.double.json'),
      value: colorOf(rules, 'constant.numeric.json'),
      keyword: colorOf(rules, 'keyword'),
      comment: colorOf(rules, 'comment')
    };
    const block = (at: Mode) =>
      css.slice(css.indexOf(at === 'light' ? '  :root {' : '  .dark {'));
    const actual = Object.fromEntries(
      Object.keys(expected).map((key) => {
        const token = `duxt-cm-${key}`;
        // `.dark` leaves out a token both modes share.
        const written = (at: Mode) =>
          new RegExp(
            `--${token}: var\\(--duxt-preset-${token}, (#\\w+)\\)`
          ).exec(block(at))?.[1];
        return [
          key,
          themeCodes[code].editor[mode][token] ??
            written(mode) ??
            written('light')
        ];
      })
    );
    expect(actual).toEqual(expected);
  });
});
