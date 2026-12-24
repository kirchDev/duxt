import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolveDuxtText } from '../app/utils/duxt-text';
import {
  chineseScript,
  configuredFallbacks,
  duxtLastLocale,
  includableSources,
  isUntranslated,
  languageCodes,
  otherChineseScript,
  readableSources,
  sameLanguage,
  scriptSafeFallbacker,
  titleSources,
  type DuxtFallbackLocale,
  type DuxtLocaleFallbacker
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
    // For a page nothing else has: English comes first, configured or not.
    for (const fallback of [original, [original, 'en-GB'], false] as const)
      expect(sourcesForRoute('/guide', code, sources, fallback)).toEqual([
        sources[1],
        sources[0]
      ]);
    expect(sourcesForRoute('/guide', code, [sources[0]!], original)).toEqual([
      sources[0]
    ]);
  });

  it('asks the configured fallback before the other languages', () => {
    const sources = ['zh-CN', 'en-GB', 'de-DE'].map((locale, index) => ({
      prefix: '',
      locale,
      isDefaultLocale: index === 0
    }));
    const chain = (code: string, fallback?: string) =>
      sourcesForRoute('/guide', code, sources, fallback).map(
        ({ locale }) => locale
      );
    expect(chain('zh-TW', 'de-DE')).toEqual(['de-DE', 'en-GB', 'zh-CN']);
    // Only for a reader who cannot read the original.
    expect(chain('fr-FR', 'de-DE')).toEqual(['de-DE', 'zh-CN']);
    expect(chain('fr-FR')).toEqual(['zh-CN']);
    expect(chain('zh-CN')).toEqual(['zh-CN']);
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

  it.each([
    ['zh-TW', { zh: '简' }],
    ['zh-TW', { 'zh-CN': '简', 'zh-Hans': '简' }],
    ['zh-CN', { 'zh-TW': '繁' }],
    ['zh', { 'zh-Hant': '繁', 'zh-HK': '繁' }]
  ])(
    '%s shows nothing where only the other script is written',
    (code, record) => {
      expect(resolveDuxtText(record, code, lookup)).toBeUndefined();
    }
  );

  it('shows another language whatever it is written in', () => {
    expect(resolveDuxtText({ zh: '简' }, 'ja-JP', lookup)).toBe('简');
    expect(
      resolveDuxtText({ zh: '简', 'fr-FR': 'Guide' }, 'zh-TW', lookup)
    ).toBe('Guide');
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

describe('a page in another language than the reader asked for', () => {
  it.each([
    ['zh-CN', 'zh-TW'],
    ['zh-TW', 'zh-CN'],
    ['zh', 'zh-HK'],
    ['zh-Hant', 'zh']
  ])(
    '%s has to be announced to %s on a site without translations',
    (from, to) => {
      expect(isUntranslated(from, to, false)).toBe(true);
      expect(isUntranslated(from, to, true)).toBe(true);
    }
  );

  it('says nothing on a site that serves every language the same pages', () => {
    expect(isUntranslated('en-GB', 'de-DE', false)).toBe(false);
    expect(isUntranslated('zh-CN', 'ja-JP', false)).toBe(false);
    expect(isUntranslated(undefined, 'zh-TW', false)).toBe(false);
  });

  it('says nothing about a sibling of one script', () => {
    expect(isUntranslated('zh', 'zh-CN', true)).toBe(false);
    expect(isUntranslated('zh-TW', 'zh-HK', true)).toBe(false);
    expect(isUntranslated('de', 'de-DE', true)).toBe(false);
  });

  it('announces another language on a translated site', () => {
    expect(isUntranslated('en-GB', 'de-DE', true)).toBe(true);
    expect(isUntranslated(undefined, 'de-DE', true)).toBe(true);
  });
});

/** Several versions of a section, none of them marked as its original. */
it.each([
  ['zh-TW', 'zh-CN'],
  ['zh-CN', 'zh-TW']
])('a route without an original gives %s no page in %s', (reader, other) => {
  const sources = [other, 'en-GB'].map((locale) => ({ prefix: '', locale }));
  expect(sourcesForRoute('/guide', reader, sources)).toEqual([
    { prefix: '', locale: 'en-GB' }
  ]);
  // Nothing else is there, so it is served with its notice.
  expect(sourcesForRoute('/guide', reader, sources.slice(0, 1))).toEqual([
    { prefix: '', locale: other }
  ]);
});

/** A partial stands inside a page without a notice of its own. */
describe('the sources a partial is read from', () => {
  const zh = { prefix: '', locale: 'zh' };
  const tw = { prefix: '', locale: 'zh-TW' };
  const en = { prefix: '', locale: 'en-GB' };
  const open = { prefix: '' };

  it('leaves the other script out in both directions', () => {
    expect(readableSources([zh, tw, en, open], 'zh-HK')).toEqual([
      tw,
      en,
      open
    ]);
    expect(readableSources([tw, zh, en, open], 'zh-CN')).toEqual([
      zh,
      en,
      open
    ]);
  });

  it('leaves every other language its chain', () => {
    expect(readableSources([zh, tw, en], 'de-DE')).toEqual([zh, tw, en]);
  });

  // The page fell back to English, and only the original has the block.
  it.each([
    ['zh-TW', zh],
    ['zh-CN', tw]
  ])('leaves it out for %s on a page in a third language', (reader, other) => {
    const chain = [en, { ...other, isDefaultLocale: true }];
    expect(includableSources(chain, reader, 'en-GB')).toEqual([en]);
    expect(includableSources(chain, reader, undefined)).toEqual([en]);
  });

  it.each([
    ['zh-TW', zh],
    ['zh-CN', tw]
  ])('gives %s the blocks of an original in the other script', (to, other) => {
    expect(includableSources([en, other], to, other.locale)).toEqual([
      en,
      other
    ]);
  });

  it('keeps one script on a page for a reader of neither', () => {
    expect(includableSources([zh, tw, en], 'pl-PL', 'zh')).toEqual([zh, en]);
  });
});

/** A sidebar is built from the original and wears the titles of these. */
describe('the sources a title is read from', () => {
  const zh = { locale: 'zh-CN', isDefaultLocale: true };
  const tw = { locale: 'zh-TW' };
  const en = { locale: 'en-GB' };

  it('asks every readable language before an original in the other script', () => {
    expect(titleSources([tw, en, zh], 'zh-TW')).toEqual([tw, en]);
    expect(titleSources([en, zh], 'zh-TW')).toEqual([en]);
    expect(
      titleSources([en, { locale: 'zh-Hant', isDefaultLocale: true }], 'zh-CN')
    ).toEqual([en]);
  });

  it('has the original alone where nothing else is there', () => {
    expect(titleSources([zh], 'zh-TW')).toEqual([zh]);
  });

  it('is the best source for everybody else', () => {
    expect(titleSources([en, zh], 'pl-PL')).toEqual([en]);
    expect(titleSources([zh], 'zh-CN')).toEqual([zh]);
    expect(titleSources([en, { isDefaultLocale: true }], 'zh-TW')).toEqual([
      en
    ]);
    expect(titleSources([], 'zh-TW')).toEqual([]);
  });
});

/**
 * Against the installed vue-i18n, not against the shape of the option: the bug
 * is a step vue-i18n takes on its own.
 */
describe('the strings of the interface', async () => {
  const require = createRequire(import.meta.url);
  const i18n = createRequire(require.resolve('@nuxtjs/i18n'));
  const vueI18n = i18n.resolve('vue-i18n');
  const load = (path: string) => import(pathToFileURL(path).href);
  const { createI18n } = (await load(vueI18n)) as {
    createI18n: (options: unknown) => {
      global: {
        t: (key: string) => string;
        te: (key: string) => boolean;
        tm: (key: string) => unknown;
        locale: { value: string };
      };
    };
  };
  // The instance vue-i18n itself asks.
  const { fallbackWithLocaleChain, registerLocaleFallbacker } = (await load(
    createRequire(vueI18n).resolve('@intlify/core-base')
  )) as {
    fallbackWithLocaleChain: DuxtLocaleFallbacker;
    registerLocaleFallbacker: (fallbacker: DuxtLocaleFallbacker) => void;
  };

  const everything = [
    'en-GB',
    'de-DE',
    'ja-JP',
    'zh',
    'zh-CN',
    'zh-TW',
    'zh-HK'
  ];

  /** A site's composer, as `locale-script-chain.ts` sets it up. */
  const composer = (
    locale: string,
    fallback: DuxtFallbackLocale,
    written: string[],
    codes = everything,
    defaultLocale = 'en-GB'
  ) => {
    registerLocaleFallbacker(
      scriptSafeFallbacker(
        fallbackWithLocaleChain,
        codes,
        duxtLastLocale(codes, defaultLocale)
      )
    );
    try {
      return createI18n({
        legacy: false,
        locale,
        fallbackLocale: fallback,
        missingWarn: false,
        fallbackWarn: false,
        messages: Object.fromEntries(
          codes.map((code) => [
            code,
            written.includes(code) ? { key: code } : { other: code }
          ])
        )
      }).global;
    } finally {
      registerLocaleFallbacker(fallbackWithLocaleChain);
    }
  };

  it('meets the step it guards against', () => {
    const { t } = createI18n({
      legacy: false,
      locale: 'zh-TW',
      fallbackLocale: 'en-GB',
      missingWarn: false,
      fallbackWarn: false,
      messages: { zh: { key: 'zh' }, 'zh-TW': {}, 'en-GB': { key: 'en-GB' } }
    }).global;
    expect(t('key')).toBe('zh');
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
      expect(composer(locale, fallback, written).t('key')).toBe(expected);
    }
  );

  /** The key is missing in the language between the two scripts. */
  it.each([
    ['zh-TW', 'zh-CN', ['de-DE', 'zh-CN']],
    ['zh-CN', 'zh-TW', ['de-DE', 'zh-TW']],
    ['zh-TW', 'zh-CN', { 'zh-TW': ['de-DE'], 'de-DE': ['zh-CN'] }],
    ['zh-CN', 'zh-TW', { 'zh-CN': ['de-DE'], 'de-DE': ['zh-TW'] }],
    [
      'zh-TW',
      'zh-CN',
      { 'zh-TW': ['ja-JP'], 'ja-JP': ['de-DE'], 'de-DE': ['zh-CN'] }
    ],
    ['zh-TW', 'zh', { default: ['de-DE'], 'de-DE': ['zh'] }]
  ] as [string, string, DuxtFallbackLocale][])(
    '%s never reaches %s through another language with %j',
    (locale, other, fallback) => {
      const { t, te, tm } = composer(locale, fallback, [other, 'en-GB']);
      expect(t('key')).toBe('en-GB');
      expect(tm('key')).toBe('en-GB');
      expect(te('key')).toBe(true);

      // Nothing the reader can use is written: the key, not the other script.
      const none = composer(locale, fallback, [other]);
      expect(none.t('key')).toBe('key');
      expect(none.te('key')).toBe(false);
    }
  );

  it('leaves that way open for the language itself', () => {
    const fallback = { 'zh-TW': ['de-DE'], 'de-DE': ['zh-CN'] };
    const site = composer('de-DE', fallback, ['zh-CN', 'en-GB']);
    expect(site.t('key')).toBe('zh-CN');
    // One composer, another reader.
    site.locale.value = 'zh-TW';
    expect(site.t('key')).toBe('en-GB');
  });

  it.each([
    ['zh-CN', 'zh-TW'],
    ['zh-TW', 'zh-CN']
  ])(
    '%s does not end at %s where only those two are served',
    (locale, other) => {
      const codes = [locale, other];
      for (const fallback of [other, [other], { [locale]: [other] }])
        expect(composer(locale, fallback, [other], codes, other).t('key')).toBe(
          'key'
        );
    }
  );

  it('adds nothing where the site switched its fallback off', () => {
    expect(composer('zh-TW', false, ['en-GB']).t('key')).toBe('key');
  });
});
