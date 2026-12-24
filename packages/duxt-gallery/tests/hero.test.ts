import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { interfaceLocales } from '../../duxt/build/config/interface-locales.ts';
import type { GalleryConfig } from '../app/types/gallery.ts';
import { galleryHero } from '../app/utils/gallery-messages.ts';

const localesDir = fileURLToPath(new URL('../i18n/locales', import.meta.url));

type Strings = Record<string, string>;

function strings(tag: string): Strings {
  const file = `${localesDir}/${tag}/duxt/gallery.json`;
  return existsSync(file)
    ? JSON.parse(readFileSync(file, 'utf8')).duxt.gallery
    : {};
}

/** The part of a vue-i18n composer the layer asks, over the shipped files. */
function heading(
  locale: string,
  count: number,
  overrides?: GalleryConfig['messages']
) {
  const tags = interfaceLocales.find(({ code }) => code === locale)?.tags ?? [];
  const own: Strings = Object.assign({}, ...tags.map(strings));
  const name = (key: string) => key.replace('duxt.gallery.', '');
  return galleryHero(
    {
      t: (key) => own[name(key)] ?? strings('en')[name(key)] ?? key,
      te: (key) => name(key) in own
    },
    locale,
    overrides,
    count
  );
}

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
    expect(heading('ru-RU', 21, overrides)).toBe('проект');
    for (const count of [0, 2, 3, 5, 22])
      expect(heading('ru-RU', count, overrides)).toBe('проектов');
  });

  it('replaces the `fewHero` of a more general one', () => {
    const overrides = {
      ru: { ...own, fewHero: 'проекта' },
      'ru-RU': { hero: 'сайтов' }
    };
    expect(heading('ru-RU', 2, overrides)).toBe('сайтов');
  });

  it('counts with its `fewHero`', () => {
    const overrides = { 'ru-RU': { ...own, fewHero: 'проекта' } };
    expect(heading('ru-RU', 2, overrides)).toBe('проекта');
    expect(heading('ru-RU', 5, overrides)).toBe('проектов');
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
    expect(heading('lv-LV', 21, overrides)).toBe('ieraksts');
    expect(heading('lv-LV', 2, overrides)).toBe('ieraksti');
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
      heading('tlh', 2, { tlh: { hero: 'Daq', singularHero: 'Daq' } });
    } finally {
      Intl.PluralRules = PluralRules;
    }
    expect(asked).toEqual([['tlh', 'en']]);
  });
});
