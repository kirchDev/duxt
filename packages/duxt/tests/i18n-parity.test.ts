import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  defaultInterfaceLocales,
  interfaceLocales,
  optInInterfaceLocales
} from '../build/config/interface-locales';

/**
 * Every language carries the whole vocabulary, and a variant carries only its
 * deviations. IN EVERY PACKAGE: the core and the companion layers ship strings
 * of their own, and a language is only as complete as the least of them.
 *
 * The third test of the family `i18n-ownership` and `contrast` belong to: an
 * asset checked directly, because no gate in front of it can see the failure.
 * A key written into `en/duxt/*.json` and forgotten in another language breaks
 * NOTHING — `fallbackLocale` renders the English word, the JSON stays valid,
 * and `lint`, `typecheck`, `build:app` and `check:a11y` all pass. The reviewer
 * cannot see it either: the diff holds the one file that changed, and the fault
 * consists precisely of the files that did not.
 *
 * What ships is a French interface with an English word in it, and the only
 * person who ever finds out is the reader.
 *
 * BOTH DIRECTIONS, because each finds a different fault. A key `en` has and
 * `fr` does not is a missing translation; a key `fr` has and `en` does not is a
 * translation of a string that no longer exists, kept alive by nobody looking.
 *
 * THE FILE LIST IS READ, NEVER LISTED — the same rule `i18n-ownership` follows,
 * so a new message file, or a new package with messages, is covered the day it
 * is written rather than the day someone remembers this test.
 */
const packagesDir = fileURLToPath(new URL('../..', import.meta.url));

const packages = readdirSync(packagesDir)
  .filter((name) => existsSync(`${packagesDir}/${name}/i18n/locales`))
  .sort();

/** The language every other one is measured against. */
const REFERENCE = 'en';

/**
 * Which folder overrides which, as the registry says it.
 *
 * `pt-BR` reads `pt` and then itself, so it ships the handful of words it
 * spells differently. `zh-CN` has a dash too and is a whole language: neither
 * Chinese script can be the base of the other.
 */
const whole = interfaceLocales
  .filter(({ tags }) => tags.length === 1)
  .map(({ tags }) => tags[0]!);
const variants = new Map(
  interfaceLocales
    .filter(({ tags }) => tags.length > 1)
    .map(({ tags }) => [tags[1]!, tags[0]!])
);

const folder = (pkg: string, lang: string) =>
  `${packagesDir}/${pkg}/i18n/locales/${lang}/duxt`;

/** Message files of one language folder, by name. */
function files(pkg: string, lang: string): string[] {
  const dir = folder(pkg, lang);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .sort();
}

/** One file's leaves, dotted path to value. */
function keys(pkg: string, lang: string, file: string): Map<string, string> {
  const json: unknown = JSON.parse(
    readFileSync(`${folder(pkg, lang)}/${file}`, 'utf8')
  );
  const out = new Map<string, string>();

  const walk = (node: unknown, path: string) => {
    if (node && typeof node === 'object') {
      for (const [key, value] of Object.entries(node)) {
        walk(value, path ? `${path}.${key}` : key);
      }
      return;
    }

    out.set(path, String(node));
  };

  walk(json, '');

  return out;
}

const placeholders = (text: string) =>
  (text.match(/\{\w+\}/g) ?? []).sort().join(' ');

describe('the shipped locales', () => {
  it('are the seven every site has and the 33 a site can ask for', () => {
    expect(defaultInterfaceLocales).toHaveLength(7);
    expect(optInInterfaceLocales).toHaveLength(33);
    expect(new Set(interfaceLocales.map(({ code }) => code)).size).toBe(40);
  });

  it('cover the core and every companion with strings of its own', () => {
    expect(packages).toEqual([
      'duxt',
      'duxt-api-reference',
      'duxt-consent',
      'duxt-gallery',
      'duxt-posthog',
      'duxt-wiki'
    ]);
  });

  it.each(packages)('%s has no folder no locale reads', (pkg) => {
    const known = new Set([...whole, ...variants.keys()]);
    const unread = readdirSync(`${packagesDir}/${pkg}/i18n/locales`).filter(
      (lang) => !known.has(lang)
    );
    expect(unread).toEqual([]);
  });
});

describe('every language carries the whole vocabulary', () => {
  const languages = packages.flatMap((pkg) =>
    whole
      .filter((lang) => lang !== REFERENCE)
      .map((lang) => [pkg, lang] as const)
  );

  it.each(languages)('%s ships %s with the English files', (pkg, lang) => {
    expect(files(pkg, lang)).toEqual(files(pkg, REFERENCE));
  });

  const pairs = languages.flatMap(([pkg, lang]) =>
    files(pkg, REFERENCE).map((file) => [pkg, lang, file] as const)
  );

  it.each(pairs)('%s/%s/duxt/%s holds the same keys', (pkg, lang, file) => {
    const expected = keys(pkg, REFERENCE, file);
    const actual = keys(pkg, lang, file);

    expect([...actual.keys()].sort()).toEqual([...expected.keys()].sort());
    for (const [key, value] of actual) {
      expect(value.trim(), key).not.toBe('');
      expect(placeholders(value), key).toBe(placeholders(expected.get(key)!));
    }
  });
});

describe('a variant carries only its deviations', () => {
  const pairs = packages.flatMap((pkg) =>
    [...variants].flatMap(([lang, base]) =>
      files(pkg, lang).map((file) => [pkg, lang, file, base] as const)
    )
  );

  it('finds the American overrides', () => {
    expect(pairs.filter(([, lang]) => lang === 'en-US')).not.toEqual([]);
  });

  it.each(pairs)('%s/%s/duxt/%s deviates from %s', (pkg, lang, file, base) => {
    expect(files(pkg, base)).toContain(file);

    const known = keys(pkg, base, file);
    const own = keys(pkg, lang, file);
    expect(own.size).toBeGreaterThan(0);

    for (const [key, value] of own) {
      expect(known.has(key), `${key} is not in ${base}`).toBe(true);
      /*
       * An override repeating its base word for word overrides nothing — and it
       * is worse than nothing: reword the base and the copy silently keeps the
       * old text, which is the exact drift the merge exists to avoid.
       */
      expect(value, `${key} repeats ${base}`).not.toBe(known.get(key));
      expect(placeholders(value), key).toBe(placeholders(known.get(key)!));
    }
  });
});

/**
 * British spellings, by the pattern rather than by the word, so a string
 * written next year is covered too.
 *
 * `-ise` is not a pattern of its own: "otherwise", "promise" and "exercise" are
 * spelled that way everywhere. The stems below are the ones an interface uses.
 */
const BRITISH = new RegExp(
  [
    'licence',
    '(?:col|behavi|fav|hon|lab|neighb|flav|harb|hum|rum)our',
    '(?:recogn|author|organ|custom|optim|minim|maxim|initial|local|normal|personal|serial|synchron|summar|categor|priorit|visual|final|general|special|standard|util|real|emphas|capital|central|critic|anonym|token|sanit|material|modern)is(?:e|ed|es|er|ing|ation|ations)',
    'analys(?:e|ed|es|ing)',
    '(?:cent|met|lit|fib|theat)re',
    'catalogue|dialogue|analogue',
    '(?:cancel|label|model|travel|signal|total|level|fuel)l(?:ed|ing|er)',
    '(?:def|off|pret)ence',
    'grey|programme|cheque|ageing|whilst|amongst|artefact|fulfil|enrol|sceptic|judgement|acknowledgement|towards'
  ]
    .map((pattern) => `\\b(?:${pattern})s?\\b`)
    .join('|'),
  'i'
);

describe('American English', () => {
  it('knows the spellings it looks for', () => {
    for (const word of ['Licence', 'colour', 'recognises', 'Authorisation'])
      expect(BRITISH.test(word), word).toBe(true);
    for (const word of ['License', 'color', 'recognizes', 'otherwise'])
      expect(BRITISH.test(word), word).toBe(false);
  });

  it.each(packages)('%s shows no British spelling', (pkg) => {
    const shown = files(pkg, 'en').flatMap((file) => {
      const overrides = files(pkg, 'en-US').includes(file)
        ? keys(pkg, 'en-US', file)
        : new Map<string, string>();
      return [...keys(pkg, 'en', file), ...overrides].filter(
        ([key, value]) =>
          (overrides.get(key) ?? value) === value && BRITISH.test(value)
      );
    });

    expect(shown).toEqual([]);
  });
});
