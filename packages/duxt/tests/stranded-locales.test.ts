import { describe, expect, it } from 'vitest';
import type { DuxtFallbackLocale } from '../app/utils/locale-script';
import { strandedLocales } from '../build/config/stranded-locales';
import { resolveSources } from '../build/sources/sources-resolve';

/** Source locales with the original first, the served locales, the fallback. */
type Site = [string[], string[], DuxtFallbackLocale, string[]];

describe('the translations no served locale reads', () => {
  it.each<Site>([
    [['en-GB', 'zh-Hant'], ['en-GB', 'zh-TW'], 'en-GB', []],
    [['en-GB', 'zh'], ['en-GB', 'zh-TW'], 'en-GB', ['zh']],
    [['en-GB', 'zh'], ['en-GB', 'zh-CN'], 'en-GB', []],
    [['en-GB', 'de'], ['en-GB', 'de-DE'], 'en-GB', []],
    [['en-GB', 'pt-PT'], ['en-GB', 'pt-BR'], 'en-GB', []],
    [['en-GB', 'fr', 'zh-Hant'], ['en-GB', 'zh-TW'], 'en-GB', ['fr']],
    [['en-GB', 'fr'], ['en-GB', 'ja-JP'], { 'ja-JP': ['fr'] }, []],
    [['en-GB', 'fr'], ['en-GB', 'ja-JP'], 'en-GB', ['fr']],
    [['zh-CN', 'fr'], ['zh-CN', 'zh-TW'], 'zh-CN', []]
  ])('%j served as %j with %j: %j', (locales, served, fallback, stranded) => {
    const resolved = resolveSources([{ path: 'docs', locales }], {
      defaultLocale: locales[0]
    });

    expect(resolved.map((source) => source.locale)).toEqual(locales);
    expect(strandedLocales(resolved, served, fallback)).toEqual(stranded);
  });

  it('names a language once, however many sources carry it', () => {
    const locales = ['en-GB', 'de', 'fr'];
    const resolved = resolveSources([
      { path: 'docs', locales },
      { path: 'demo', slug: 'demo', locales }
    ]);

    expect(strandedLocales(resolved, ['en-GB', 'de-DE'], 'en-GB')).toEqual([
      'fr'
    ]);
  });
});
