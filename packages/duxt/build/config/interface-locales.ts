import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Every locale duxt ships interface strings for.
 *
 * `code`, `language` and `name` are what @nuxtjs/i18n routes, announces and
 * shows. `name` is the endonym, because a language switcher has to be readable
 * to somebody who does not read the current language. `dir` is only written for
 * a right-to-left locale.
 *
 * `tags` are the message folders of the locale, base first. THE LANGUAGE
 * CARRIES THE STRINGS, THE REGION ONLY ITS DEVIATIONS: `pt-BR` reads `pt/` and
 * then overwrites the words Brazil spells differently. A package without a
 * deviation has no folder for the region at all.
 *
 * Chinese has no `zh/` folder on purpose. Simplified and Traditional are two
 * scripts, so neither can be the base the other one deviates from.
 */
export interface DuxtInterfaceLocale {
  code: string;
  language: string;
  name: string;
  dir?: 'rtl';
  tags: string[];
}

const locale = (
  code: string,
  name: string,
  tags: string[],
  dir?: 'rtl'
): DuxtInterfaceLocale => ({
  code,
  language: code,
  name,
  ...(dir ? { dir } : {}),
  tags
});

/** Served by every site that does not choose its languages. */
export const defaultInterfaceLocales: DuxtInterfaceLocale[] = [
  locale('en-GB', 'English (UK)', ['en']),
  locale('en-US', 'English (US)', ['en', 'en-US']),
  locale('de-DE', 'Deutsch', ['de']),
  locale('es-ES', 'Español', ['es']),
  locale('fr-FR', 'Français', ['fr']),
  locale('pt-PT', 'Português', ['pt']),
  locale('pt-BR', 'Português (Brasil)', ['pt', 'pt-BR'])
];

/**
 * Served only by a site that names them in `duxt.locales`.
 *
 * OPT-IN BECAUSE A LOCALE IS A SET OF ROUTES. Adding one to every site would
 * add its pages, its `hreflang` entries and its switcher line to sites that
 * never asked for them.
 */
export const optInInterfaceLocales: DuxtInterfaceLocale[] = [
  locale('it-IT', 'Italiano', ['it']),
  locale('nl-NL', 'Nederlands', ['nl']),
  locale('pl-PL', 'Polski', ['pl']),
  locale('cs-CZ', 'Čeština', ['cs']),
  locale('sv-SE', 'Svenska', ['sv']),
  locale('da-DK', 'Dansk', ['da']),
  locale('nb-NO', 'Norsk bokmål', ['nb']),
  locale('fi-FI', 'Suomi', ['fi']),
  locale('el-GR', 'Ελληνικά', ['el']),
  locale('hu-HU', 'Magyar', ['hu']),
  locale('ro-RO', 'Română', ['ro']),
  locale('uk-UA', 'Українська', ['uk']),
  locale('ru-RU', 'Русский', ['ru']),
  locale('tr-TR', 'Türkçe', ['tr']),
  locale('ja-JP', '日本語', ['ja']),
  locale('ko-KR', '한국어', ['ko']),
  locale('zh-CN', '简体中文', ['zh-CN']),
  locale('zh-TW', '繁體中文', ['zh-TW']),
  locale('id-ID', 'Bahasa Indonesia', ['id']),
  locale('vi-VN', 'Tiếng Việt', ['vi']),
  locale('th-TH', 'ไทย', ['th']),
  locale('hi-IN', 'हिन्दी', ['hi']),
  locale('ar', 'العربية', ['ar'], 'rtl'),
  locale('he-IL', 'עברית', ['he'], 'rtl'),
  locale('de-CH', 'Deutsch (Schweiz)', ['de', 'de-CH']),
  locale('fr-CH', 'Français (Suisse)', ['fr', 'fr-CH']),
  locale('it-CH', 'Italiano (Svizzera)', ['it', 'it-CH']),
  locale('de-AT', 'Deutsch (Österreich)', ['de', 'de-AT']),
  locale('nl-BE', 'Nederlands (België)', ['nl', 'nl-BE']),
  locale('fr-CA', 'Français (Canada)', ['fr', 'fr-CA']),
  locale('en-CA', 'English (Canada)', ['en', 'en-CA']),
  locale('en-AU', 'English (Australia)', ['en', 'en-AU']),
  locale('es-MX', 'Español (México)', ['es', 'es-MX'])
];

export const interfaceLocales: DuxtInterfaceLocale[] = [
  ...defaultInterfaceLocales,
  ...optInInterfaceLocales
];

/**
 * The message files a package has for a locale, relative to its `locales`
 * folder and in the order i18n merges them.
 *
 * Read from the folder rather than listed, so a new message file cannot be
 * written for a language and forgotten in the list that loads it.
 */
export function interfaceMessageFiles(
  localesDir: string,
  tags: readonly string[]
): string[] {
  return tags.flatMap((tag) => {
    const dir = join(localesDir, tag, 'duxt');
    if (!existsSync(dir)) return [];

    return readdirSync(dir)
      .filter((file) => file.endsWith('.json'))
      .sort()
      .map((file) => `${tag}/duxt/${file}`);
  });
}

/**
 * The switcher's flag for a locale, or nothing for one without a region.
 *
 * `ar` names no country, and a flag guessed from a language is wrong more often
 * than it is right. `flagFor` in `DuxtLocale.vue` derives the same name.
 */
export function flagIcon(code: string): string | undefined {
  const region = code.split('-')[1];

  return region && /^[a-z]{2}$/i.test(region)
    ? `flag:${region.toLowerCase()}-4x3`
    : undefined;
}
