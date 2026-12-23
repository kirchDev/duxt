import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolveDuxtText } from '../app/utils/duxt-text';
import {
  chineseScript,
  configuredFallbacks,
  languageCodes,
  otherChineseScript,
  sameLanguage,
  scriptSafeFallback,
  type DuxtFallbackLocale
} from '../app/utils/locale-script';
import { sectionTargetsByCollection } from '../build/content/section-routing';
import { localeChain, sourcesForRoute } from '../build/sources/sources-resolve';

/**
 * Simplified and Traditional Chinese are never each other's fallback.
 *
 * Every case runs in BOTH directions, because a rule that only looks at the
 * reader's code passes half of them.
 */
describe('the script of a Chinese locale', () => {
  it.each([
    ['zh', 'Hans'],
    ['zh-CN', 'Hans'],
    ['zh-SG', 'Hans'],
    ['zh-Hans', 'Hans'],
    ['zh-Hans-HK', 'Hans'],
    ['zh-TW', 'Hant'],
    ['zh-HK', 'Hant'],
    ['zh-MO', 'Hant'],
    ['zh-Hant', 'Hant'],
    ['zh-Hant-CN', 'Hant']
  ])('%s is %s', (code, script) => {
    expect(chineseScript(code)).toBe(script);
  });

  it('asks nothing of another language', () => {
    expect(chineseScript('ja-JP')).toBeUndefined();
    expect(chineseScript('sr-Latn')).toBeUndefined();
  });
});

describe('one language', () => {
  it('keeps the siblings of every other language', () => {
    expect(sameLanguage('pt-BR', 'pt-PT')).toBe(true);
    expect(sameLanguage('sr-Latn', 'sr-Cyrl')).toBe(true);
    expect(sameLanguage('de-DE', 'en-GB')).toBe(false);
    expect(languageCodes('pt-BR')).toEqual(['pt']);
  });

  it('separates the scripts and keeps the regions of one script', () => {
    expect(sameLanguage('zh', 'zh-CN')).toBe(true);
    expect(sameLanguage('zh-HK', 'zh-TW')).toBe(true);
    expect(sameLanguage('zh-CN', 'zh-TW')).toBe(false);
    expect(sameLanguage('zh-TW', 'zh')).toBe(false);
    expect(otherChineseScript('zh-TW', 'zh')).toBe(true);
    expect(otherChineseScript('zh-TW', 'en-GB')).toBe(false);
    expect(languageCodes('zh-CN')).toEqual(['zh-Hans', 'zh']);
    expect(languageCodes('zh-TW')).toEqual(['zh-Hant']);
  });
});

describe('the chain a page is read through', () => {
  const all = ['zh', 'zh-CN', 'zh-TW', 'zh-HK', 'zh-Hant', 'en-GB'];

  it.each([
    ['zh-CN', ['zh-CN', 'zh', undefined]],
    ['zh-TW', ['zh-TW', 'zh-Hant', 'zh-HK', undefined]],
    ['zh-HK', ['zh-HK', 'zh-Hant', 'zh-TW', undefined]]
  ])('%s stays in its script', (code, chain) => {
    expect(localeChain(code, all)).toEqual(chain);
  });

  it.each([
    ['zh-CN', 'zh-TW'],
    ['zh-TW', 'zh-CN']
  ])('%s skips a configured fallback to %s', (code, other) => {
    expect(localeChain(code, [other, 'en-GB'], [other, 'en-GB'])).toEqual([
      'en-GB',
      undefined
    ]);
    expect(
      localeChain(code, [other, 'en-GB'], { [code]: [`${other}!`, 'en-GB'] })
    ).toEqual(['en-GB', undefined]);
  });

  it('lets another language fall back to Chinese as configured', () => {
    expect(localeChain('ja-JP', ['zh-CN'], 'zh-CN')).toEqual([
      'zh-CN',
      undefined
    ]);
  });

  /** OQ-1: the original is the last resort, in whatever script it was written. */
  it.each([
    ['zh-CN', 'zh-TW'],
    ['zh-TW', 'zh-CN']
  ])('%s still reaches an original written in %s', (code, original) => {
    const sources = [
      { prefix: '', locale: original, isDefaultLocale: true },
      { prefix: '', locale: 'en-GB', isDefaultLocale: false }
    ];
    expect(sourcesForRoute('/guide', code, sources, original)).toEqual([
      sources[0]
    ]);
    // A configured fallback the reader can use comes first.
    expect(
      sourcesForRoute('/guide', code, sources, [original, 'en-GB'])
    ).toEqual([sources[1], sources[0]]);
  });
});

describe('a configured label', () => {
  const lookup = () => undefined;

  it.each([
    ['zh-TW', { zh: '简', 'en-GB': 'Guide' }],
    ['zh-CN', { 'zh-TW': '繁', 'en-GB': 'Guide' }]
  ])('%s reads English over the other script', (code, record) => {
    expect(resolveDuxtText(record, code, lookup)).toBe('Guide');
  });

  it('reads a sibling of the same script', () => {
    expect(resolveDuxtText({ zh: '简', 'zh-TW': '繁' }, 'zh-HK', lookup)).toBe(
      '繁'
    );
  });

  it('shows the other script when nothing else is written', () => {
    expect(resolveDuxtText({ zh: '简' }, 'zh-TW', lookup)).toBe('简');
  });
});

describe('a section redirect', () => {
  const routing = {
    sectionTargets: {
      '/zh-CN/guide': '/zh-CN/guide/a',
      '/zh-TW/guide': '/zh-TW/guide/b'
    },
    sectionLocales: ['zh-CN', 'zh-TW']
  };

  it('gives a folder the routes of its own script', () => {
    const targets = sectionTargetsByCollection(routing, [
      { collection: 'simplified', locale: 'zh' },
      { collection: 'traditional', locale: 'zh-Hant' }
    ]);
    expect(targets.get('simplified')).toEqual({ '/guide': '/guide/a' });
    expect(targets.get('traditional')).toEqual({ '/guide': '/guide/b' });
  });
});

describe('the fallbacks a site configured', () => {
  it('reads every form vue-i18n takes', () => {
    expect(configuredFallbacks('de-DE', 'en-GB')).toEqual(['en-GB']);
    expect(configuredFallbacks('de-DE', ['fr-FR', 'en-GB'])).toEqual([
      'fr-FR',
      'en-GB'
    ]);
    expect(
      configuredFallbacks('de-DE', { 'de-DE': ['fr-FR!'], default: ['en-GB'] })
    ).toEqual(['fr-FR', 'en-GB']);
    expect(configuredFallbacks('de-DE', false)).toEqual([]);
  });
});

/**
 * Against the installed vue-i18n, not against the shape of the option: the bug
 * is a step vue-i18n takes on its own.
 */
describe('the strings of the interface', async () => {
  const require = createRequire(import.meta.url);
  const i18n = createRequire(require.resolve('@nuxtjs/i18n'));
  const { createI18n } = (await import(
    pathToFileURL(i18n.resolve('vue-i18n')).href
  )) as {
    createI18n: (options: unknown) => {
      global: { t: (key: string) => string };
    };
  };
  const codes = ['en-GB', 'de-DE', 'zh', 'zh-CN', 'zh-TW', 'zh-HK'];
  const say = (
    locale: string,
    fallback: DuxtFallbackLocale,
    written: string[]
  ) =>
    createI18n({
      legacy: false,
      locale,
      fallbackLocale: scriptSafeFallback(fallback, codes, 'en-GB'),
      missingWarn: false,
      fallbackWarn: false,
      messages: Object.fromEntries(
        codes.map((code) => [code, written.includes(code) ? { key: code } : {}])
      )
    }).global.t('key');

  it('leaves the value alone without a Chinese locale', () => {
    expect(scriptSafeFallback('en-GB', ['en-GB', 'de-DE'], 'en-GB')).toBe(
      'en-GB'
    );
  });

  it.each([
    ['zh-TW', 'en-GB', ['zh', 'zh-CN', 'en-GB'], 'en-GB'],
    ['zh-CN', 'en-GB', ['zh-TW', 'en-GB'], 'en-GB'],
    ['zh-CN', 'en-GB', ['zh', 'en-GB'], 'zh'],
    ['zh-HK', 'en-GB', ['zh', 'en-GB'], 'en-GB'],
    ['zh-HK', { 'zh-HK': ['zh-TW!'] }, ['zh-TW', 'en-GB'], 'zh-TW'],
    ['zh-TW', 'zh-CN', ['zh', 'zh-CN', 'en-GB'], 'en-GB'],
    ['zh-CN', 'zh-TW', ['zh-TW', 'en-GB'], 'en-GB'],
    ['zh-TW', ['zh-CN', 'de-DE'], ['zh-CN', 'de-DE'], 'de-DE'],
    ['zh-TW', { default: ['zh-CN'] }, ['zh-CN', 'en-GB'], 'en-GB'],
    ['de-DE', 'zh-CN', ['zh-CN', 'en-GB'], 'zh-CN'],
    ['de-DE', 'en-GB', ['zh-CN', 'en-GB'], 'en-GB']
  ] as [string, DuxtFallbackLocale, string[], string][])(
    '%s with fallback %j over %j reads %s',
    (locale, fallback, written, expected) => {
      expect(say(locale, fallback, written)).toBe(expected);
    }
  );
});
