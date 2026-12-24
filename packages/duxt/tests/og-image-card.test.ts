import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Nuxt } from '@nuxt/schema';
import type { NitroConfig } from 'nitropack/types';
import { afterEach, describe, expect, it } from 'vitest';
import {
  duxtOgDirection,
  duxtOgSummary,
  duxtOgText,
  duxtOgWidth
} from '../app/utils/og-image';
import { cardFonts, setupCardFonts } from '../build/og-image/card-fonts';

describe('duxtOgDirection', () => {
  /** The options are the card's address, so an existing one must not move. */
  it('names a right-to-left card only', () => {
    expect(duxtOgDirection('ltr')).toEqual({});
    expect(duxtOgDirection('rtl')).toEqual({ dir: 'rtl' });
  });
});

describe('duxtOgText', () => {
  it('drops vowel signs and keeps the letters', () => {
    expect(duxtOgText('شغّل الأمرَ مؤقتًا')).toBe('شغل الأمر مؤقتا');
    expect(duxtOgText('שָׁלוֹם')).toBe('שלום');
  });

  /** An alef with a separate hamza is one letter, not a letter and a sign. */
  it('joins a letter written in two parts first', () => {
    expect(duxtOgText('\u0627\u0654')).toBe('\u0623');
  });

  it('leaves other languages alone', () => {
    const text = 'Überprüfung — tiếng Việt, हिन्दी, ภาษาไทย';
    expect(duxtOgText(text)).toBe(text);
  });
});

describe('duxtOgSummary', () => {
  it('keeps a description that fits', () => {
    expect(duxtOgSummary('  Short and whole.  ')).toBe('Short and whole.');
  });

  it('cuts a long one after a whole word, without its punctuation', () => {
    const text = `${'word '.repeat(26)}last, afterwards`;

    expect(duxtOgSummary(text)).toBe(`${'word '.repeat(26)}last…`);
  });

  it('cuts a text without spaces at the end of a word', () => {
    const word = 'ドキュメント';
    const summary = duxtOgSummary(word.repeat(30));

    expect(summary.endsWith('…')).toBe(true);
    expect(duxtOgWidth(summary)).toBeGreaterThan(100);
    expect(duxtOgWidth(summary)).toBeLessThanOrEqual(142);
  });

  it('does not cut such a text at the one space near its start', () => {
    const summary = duxtOgSummary(`Nuxt ${'文档主题'.repeat(40)}`);

    expect(summary.length).toBeGreaterThan(50);
  });

  it('counts a Chinese, Japanese or Korean letter twice', () => {
    expect(duxtOgWidth('abc')).toBe(3);
    expect(duxtOgWidth('文档')).toBe(4);
    expect(duxtOgWidth('문서')).toBe(4);
  });
});

describe('cardFonts', () => {
  it('goes by the script a locale is written in', () => {
    expect(cardFonts(['en-GB', 'he-IL', 'ar'])).toEqual(['arabic', 'hebrew']);
    expect(cardFonts(['fa-IR', 'ur-PK'])).toEqual(['arabic']);
    expect(cardFonts(['en-GB', 'ja-JP', 'ru-RU', 'not a locale'])).toEqual([]);
  });
});

describe('setupCardFonts', () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true });
  });

  function run(locales: string[]) {
    const rootDir = mkdtempSync(join(tmpdir(), 'duxt-card-fonts-'));
    roots.push(rootDir);
    const assets: { dir: string }[] = [];
    const css: string[] = [];
    const prerender: NitroConfig = {};
    const nitro = {
      publicAssets: assets,
      hooks: {
        hook: (_name: string, run: (config: NitroConfig) => void) =>
          run(prerender)
      }
    };
    setupCardFonts({
      options: {
        rootDir,
        css,
        i18n: { locales: locales.map((code) => ({ code })) }
      },
      hook: (_name: string, run: (nitro: unknown) => void) => run(nitro)
    } as unknown as Nuxt);

    return { assets, css, prerender };
  }

  it('adds nothing to a site without such a locale', () => {
    expect(run(['en-GB', 'de-DE'])).toEqual({
      assets: [],
      css: [],
      prerender: {}
    });
  });

  /** A face whose URL serves nothing is a card full of empty boxes. */
  it('serves every file its stylesheets name', () => {
    const { assets, css } = run(['en-GB', 'ar', 'he-IL']);
    const urls = css.flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/url\('([^']+)'\)/g)].map(
        (match) => match[1]!
      )
    );

    expect(urls).toHaveLength(4);
    for (const url of urls)
      expect(existsSync(join(assets[0]!.dir, url)), url).toBe(true);
    expect(readdirSync(join(assets[0]!.dir, '_duxt/fonts'))).toHaveLength(4);
  });

  /** It serves no public assets, so a prerendered card had empty boxes. */
  it('gives the prerenderer a route to the same files', () => {
    const { prerender } = run(['en-GB', 'ar']);

    expect(prerender.handlers).toHaveLength(1);
    expect(prerender.handlers![0]!.route).toBe('/_duxt/fonts/:file');
    expect(existsSync(prerender.handlers![0]!.handler as string)).toBe(true);
    expect(readdirSync(prerender.serverAssets![0]!.dir!)).toHaveLength(2);
  });
});
