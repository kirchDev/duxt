import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  fallbackWithLocaleChain,
  registerLocaleFallbacker,
  type LocaleFallbacker
} from '@intlify/core-base';
import { createI18n, type FallbackLocale } from 'vue-i18n';
import { interfaceLocales } from '../../duxt/build/config/interface-locales.ts';
import {
  scriptSafeFallbacker,
  type DuxtLocaleFallbacker
} from '../../duxt/app/utils/locale-script.ts';
import type { GalleryConfig } from '../app/types/gallery.ts';
import { galleryHero } from '../app/utils/gallery-hero.ts';

const localesDir = fileURLToPath(new URL('../i18n/locales', import.meta.url));

type Strings = Record<string, string>;

function strings(tag: string): Strings {
  const file = `${localesDir}/${tag}/duxt/gallery.json`;
  return existsSync(file)
    ? JSON.parse(readFileSync(file, 'utf8')).duxt.gallery
    : {};
}

/** The strings a locale is served with: a site's own files come last. */
function catalogue(code: string, file: Strings = {}): Strings {
  const tags = interfaceLocales.find((entry) => entry.code === code)?.tags;
  return Object.assign({}, ...(tags ?? []).map(strings), file);
}

interface Site {
  overrides?: GalleryConfig['messages'];
  /** Strings from the site's own locale files. */
  files?: Record<string, Strings>;
  fallbackLocale?: FallbackLocale;
  /** What it serves beside the reader's locale. */
  serves?: string[];
}

/** The heading as vue-i18n itself resolves it. */
function heading(locale: string, count: number, site: Site = {}) {
  const served = new Set([
    locale,
    'en-GB',
    ...(site.serves ?? []),
    ...Object.keys(site.files ?? {})
  ]);
  const { global } = createI18n({
    legacy: false,
    locale,
    fallbackLocale: site.fallbackLocale ?? 'en-GB',
    missingWarn: false,
    fallbackWarn: false,
    messages: Object.fromEntries(
      [...served].map((code) => [
        code,
        { duxt: { gallery: catalogue(code, site.files?.[code]) } }
      ])
    )
  });
  return galleryHero(
    global as unknown as Parameters<typeof galleryHero>[0],
    locale,
    site.overrides,
    count
  );
}

/** `heading` with nothing but a site's `gallery.messages`. */
const overridden = (
  locale: string,
  count: number,
  overrides: GalleryConfig['messages']
) => heading(locale, count, { overrides });

describe('the heading counts its entries', () => {
  // By hand, not from `Intl.PluralRules`: the table says what is right.
  const table: Record<string, Record<string, number[]>> = {
    'ru-RU': {
      запись: [1, 21, 101],
      записи: [2, 3, 4, 22, 23, 24, 102],
      записей: [0, 5, 11, 12, 14, 20, 25, 111, 112]
    },
    'uk-UA': {
      запис: [1, 21, 101],
      записи: [2, 3, 4, 22, 23, 24, 102],
      записів: [0, 5, 11, 12, 14, 20, 25, 111, 112]
    },
    'pl-PL': {
      wpis: [1],
      wpisy: [2, 3, 4, 22, 23, 24, 102],
      wpisów: [0, 5, 11, 12, 14, 20, 21, 25, 101, 112]
    },
    'cs-CZ': {
      položka: [1],
      položky: [2, 3, 4],
      položek: [0, 5, 11, 20, 21, 22, 23, 24, 101, 102]
    },
    'ro-RO': {
      intrare: [1],
      intrări: [0, 2, 3, 19, 101, 119],
      'de intrări': [20, 21, 100, 120]
    }
  };

  it.each(Object.entries(table))('in %s', (locale, forms) => {
    for (const [word, counts] of Object.entries(forms))
      for (const count of counts)
        expect(`${count} ${heading(locale, count)}`).toBe(`${count} ${word}`);
  });

  it.each(
    interfaceLocales.map(({ code }) => code).filter((code) => !(code in table))
  )('with the singular for one entry alone in %s', (locale) => {
    const { hero, singularHero } = Object.assign(
      {},
      ...interfaceLocales.find(({ code }) => code === locale)!.tags.map(strings)
    ) as Strings;

    expect(heading(locale, 1)).toBe(singularHero);
    for (const count of [0, 2, 3, 5, 11, 21, 101, 1_000_000])
      expect(heading(locale, count), String(count)).toBe(hero);
  });

  it('has a word for each form a shipped language counts with', () => {
    // Arabic also has a dual, which the heading writes as its plural.
    const folders = readdirSync(localesDir).filter(
      (tag) => 'hero' in strings(tag)
    );
    const three = folders.filter((tag) => {
      const forms = new Set(
        Array.from({ length: 200 }, (_, count) =>
          new Intl.PluralRules(tag).select(count)
        )
      );
      return forms.has('few');
    });
    expect(three.sort()).toEqual(['ar', 'cs', 'pl', 'ro', 'ru', 'uk']);
    expect(
      folders.filter((tag) => strings(tag).fewHero !== strings(tag).hero).sort()
    ).toEqual(['cs', 'pl', 'ro', 'ru', 'uk']);
  });
});

describe("a site's own heading", () => {
  const own = { hero: 'проектов', singularHero: 'проект' };

  it('stands for every plural without a `fewHero`', () => {
    const overrides = { 'ru-RU': own };
    expect(overridden('ru-RU', 21, overrides)).toBe('проект');
    for (const count of [0, 2, 3, 5, 22])
      expect(overridden('ru-RU', count, overrides)).toBe('проектов');
  });

  it('replaces the `fewHero` of a more general one', () => {
    const overrides = {
      ru: { ...own, fewHero: 'проекта' },
      'ru-RU': { hero: 'сайтов' }
    };
    expect(overridden('ru-RU', 2, overrides)).toBe('сайтов');
  });

  it('counts with its `fewHero`', () => {
    const overrides = { 'ru-RU': { ...own, fewHero: 'проекта' } };
    expect(overridden('ru-RU', 2, overrides)).toBe('проекта');
    expect(overridden('ru-RU', 5, overrides)).toBe('проектов');
  });
});

describe('a language the layer has no words for', () => {
  // Latvian counts 21 like 1 and Malay has one form: neither fits English.
  it.each(['lv-LV', 'ms-MY'])('counts English words in English: %s', (code) => {
    expect(heading(code, 1)).toBe('entry');
    for (const count of [0, 2, 21])
      expect(heading(code, count)).toBe('entries');
  });

  it("counts a site's words by its own rules", () => {
    const overrides = {
      'lv-LV': { hero: 'ieraksti', singularHero: 'ieraksts' }
    };
    expect(overridden('lv-LV', 21, overrides)).toBe('ieraksts');
    expect(overridden('lv-LV', 2, overrides)).toBe('ieraksti');
  });

  it('does not follow the language of the machine', () => {
    // Without a second choice, an unknown code takes the server's language on
    // the server and the reader's in the browser.
    const asked: unknown[] = [];
    const { PluralRules } = Intl;
    Intl.PluralRules = function (locales: string[]) {
      asked.push(locales);
      return new PluralRules(locales);
    } as unknown as typeof PluralRules;
    try {
      overridden('tlh', 2, { tlh: { hero: 'Daq', singularHero: 'Daq' } });
    } finally {
      Intl.PluralRules = PluralRules;
    }
    expect(asked).toEqual([['tlh', 'en']]);
  });
});

describe('the forms and the language of the word they belong to', () => {
  const counts = [0, 1, 2, 5, 21, 101];
  type Form = 'hero' | 'singularHero' | 'fewHero';
  /** By hand: the form each count takes, where the forms belong together. */
  const rules: Record<string, Form[]> = {
    ru: [
      'hero',
      'singularHero',
      'fewHero',
      'hero',
      'singularHero',
      'singularHero'
    ],
    lv: [
      'hero',
      'singularHero',
      'hero',
      'hero',
      'singularHero',
      'singularHero'
    ],
    kk: ['hero', 'singularHero', 'hero', 'hero', 'hero', 'hero'],
    en: ['hero', 'singularHero', 'hero', 'hero', 'hero', 'hero']
  };

  const word = (form: Form) => `site ${form}`;
  const written: Form[][] = [
    ['hero'],
    ['singularHero'],
    ['fewHero'],
    ['hero', 'singularHero'],
    ['hero', 'fewHero'],
    ['singularHero', 'fewHero'],
    ['hero', 'singularHero', 'fewHero']
  ];

  // The reader's locale, and the shipped catalogue behind the site's words.
  const readers: [string, string, Site][] = [
    ['ru-RU', 'ru', {}],
    [
      'ru-KZ',
      'ru',
      {
        serves: ['ru-RU'],
        fallbackLocale: { 'ru-KZ': ['ru-RU'], default: ['en-GB'] }
      }
    ],
    [
      'kk-KZ',
      'ru',
      {
        serves: ['ru-RU'],
        fallbackLocale: { 'kk-KZ': ['ru-RU'], default: ['en-GB'] }
      }
    ],
    ['ru-KZ', 'en', {}],
    ['lv-LV', 'en', {}]
  ];

  const cases = readers.flatMap(([locale, shipped, site]) =>
    (['own', 'sibling', 'en-GB', 'file'] as const).flatMap((whose) =>
      written.map((forms) => ({ locale, shipped, site, whose, forms }))
    )
  );

  it.each(cases)(
    '$locale over $shipped, $whose writes $forms',
    ({ locale, shipped, site, whose, forms }) => {
      const language = locale.split('-')[0]!;
      const words = Object.fromEntries(forms.map((form) => [form, word(form)]));
      const code = {
        own: locale,
        sibling: language,
        'en-GB': 'en-GB',
        file: ''
      }[whose];
      // The English words replace only the English fallback.
      const unread = whose === 'en-GB' && locale === 'ru-RU';
      const mine = (form: Form) => !unread && forms.includes(form);
      const text = (form: Form) =>
        mine(form) ? word(form) : strings(shipped)[form]!;
      const counted = mine('hero')
        ? whose === 'en-GB'
          ? 'en'
          : language
        : shipped;

      const shown = counts.map((count) =>
        heading(locale, count, {
          ...site,
          ...(whose === 'file'
            ? { files: { [locale]: words } }
            : { overrides: { [code]: words } })
        })
      );
      expect(shown).toEqual(
        counts.map((count, index) => {
          const form = rules[counted]![index]!;
          return count === 1 || mine(form) === mine('hero')
            ? text(form)
            : text('hero');
        })
      );
    }
  );

  it('keeps a plural that says nothing about the count', () => {
    const overrides = { ru: { hero: 'в каталоге' } };
    expect(counts.map((count) => overridden('ru', count, overrides))).toEqual([
      'в каталоге',
      'entry',
      'в каталоге',
      'в каталоге',
      'в каталоге',
      'в каталоге'
    ]);
  });

  it('counts a configured fallback by its own language', () => {
    const site = {
      serves: ['ru-RU'],
      fallbackLocale: { 'ru-KZ': ['ru-RU'], default: ['en-GB'] }
    };
    expect(counts.map((count) => heading('ru-KZ', count, site))).toEqual([
      'записей',
      'запись',
      'записи',
      'записей',
      'запись',
      'запись'
    ]);
  });

  const lithuanian = {
    hero: 'įrašų',
    singularHero: 'įrašas',
    fewHero: 'įrašai'
  };

  it('counts a fallback the site wrote itself by its language', () => {
    const site = {
      files: { 'lt-LT': lithuanian },
      fallbackLocale: ['lt-LT', 'en-GB']
    };
    expect(counts.map((count) => heading('sgs', count, site))).toEqual([
      'įrašų',
      'įrašas',
      'įrašai',
      'įrašai',
      'įrašas',
      'įrašas'
    ]);
  });

  it('takes no form from the catalogue behind the one with the plural', () => {
    const site = {
      files: { 'lt-LT': { hero: 'įrašų' }, sgs: { fewHero: 'įrašā' } },
      serves: ['ru-RU'],
      fallbackLocale: ['lt-LT', 'ru-RU']
    };
    expect(counts.map((count) => heading('sgs', count, site))).toEqual([
      'įrašų',
      'запись',
      'įrašų',
      'įrašų',
      'įrašų',
      'įrašų'
    ]);
  });

  it('tells two catalogues with the same words apart by their order', () => {
    // Kazakh here is a copy of the Russian file, and counts 21 otherwise.
    const files = { 'kk-KZ': strings('ru') };
    const serves = ['ru-RU'];
    const at21 = (fallbackLocale: string[]) =>
      heading('ru-KZ', 21, { files, serves, fallbackLocale });
    expect(at21(['ru-RU', 'kk-KZ'])).toBe('запись');
    expect(at21(['kk-KZ', 'ru-RU'])).toBe('записей');
  });

  it('counts a last locale that only the fallbacker of duxt adds', () => {
    // A Chinese reader ends there, whatever `fallbackLocale` names.
    registerLocaleFallbacker(
      scriptSafeFallbacker(
        fallbackWithLocaleChain as DuxtLocaleFallbacker,
        ['zh-HK', 'zh-CN', 'ru-RU'],
        'ru-RU'
      ) as LocaleFallbacker
    );
    try {
      const site = { serves: ['ru-RU', 'zh-CN'], fallbackLocale: 'zh-CN' };
      expect(heading('zh-HK', 2, site)).toBe('записи');
      expect(heading('zh-HK', 21, site)).toBe('запись');
    } finally {
      registerLocaleFallbacker(fallbackWithLocaleChain);
    }
  });

  it('counts a code that is no language tag in English', () => {
    const files = { ru_RU: { ...strings('ru'), hero: 'сайтов' } };
    expect(heading('ru_RU', 1, { files })).toBe('запись');
    expect(heading('ru_RU', 21, { files })).toBe('сайтов');
  });

  it('knows the shipped forms in every locale', () => {
    for (const { code } of interfaceLocales) {
      const { heroForms, hero, singularHero, fewHero } = catalogue(code);
      expect(heroForms, code).toBe([hero, singularHero, fewHero].join(' / '));
    }
  });
});
