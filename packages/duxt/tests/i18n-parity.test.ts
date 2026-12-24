import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'vue/compiler-sfc';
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

/**
 * The languages with a script of their own, where an English value left in the
 * catalogue shows at a glance. A value of a Latin-script language may equal the
 * English one by right, so those cannot be told apart.
 */
const SCRIPTS: Record<string, RegExp> = {
  ar: /\p{Script=Arabic}/u,
  el: /\p{Script=Greek}/u,
  he: /\p{Script=Hebrew}/u,
  hi: /\p{Script=Devanagari}/u,
  ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u,
  ko: /\p{Script=Hangul}/u,
  ru: /\p{Script=Cyrillic}/u,
  th: /\p{Script=Thai}/u,
  uk: /\p{Script=Cyrillic}/u,
  'zh-CN': /\p{Script=Han}/u,
  'zh-TW': /\p{Script=Han}/u
};

/** Names and technical words that are written the same way everywhere. */
const SAME_EVERYWHERE = new Set([
  'Webhook',
  'JSON',
  'cURL',
  'Cookie',
  'cookie'
]);

describe('no English is left in a catalogue', () => {
  const pairs = packages.flatMap((pkg) =>
    Object.keys(SCRIPTS).map((lang) => [pkg, lang] as const)
  );

  it.each(pairs)('%s writes %s in its own script', (pkg, lang) => {
    const english = files(pkg, lang).flatMap((file) =>
      [...keys(pkg, lang, file)]
        .filter(([, value]) => {
          const words = value.replace(/\{\w+\}/g, '');
          return (
            /\p{Script=Latin}{2,}/u.test(words) &&
            !SCRIPTS[lang]!.test(words) &&
            !SAME_EVERYWHERE.has(value)
          );
        })
        .map(([key, value]) => `${key}: ${value}`)
    );

    expect(english).toEqual([]);
  });
});

/** What a locale shows of one package: its base, with its own words on top. */
function shownIn(pkg: string, code: string): Map<string, string> {
  const { tags } = interfaceLocales.find((locale) => locale.code === code)!;
  return new Map(
    tags.flatMap((tag) =>
      files(pkg, tag).flatMap((file) => [...keys(pkg, tag, file)])
    )
  );
}

describe('Swiss German', () => {
  /*
   * Read as shown, not as written in `de-CH`: the string that is wrong is the
   * one nobody put there, a new `ß` in `de` that the variant inherits.
   */
  it.each(packages)('%s shows no ß and no German quotation marks', (pkg) => {
    const shown = shownIn(pkg, 'de-CH');
    expect(shown.size).toBeGreaterThanOrEqual(shownIn(pkg, 'de-DE').size);
    expect([...shown].filter(([, value]) => /[ßẞ„“]/.test(value))).toEqual([]);
  });
});

/**
 * Every message with a number in it, which no language may have to inflect: a
 * message has one form, and Russian wants three. A new one costs a line here
 * and a look at what it says for 1, 2, 5 and 21 in each language.
 */
const COUNTED = [
  'duxt.changelog.more',
  'duxt.openapi.fields',
  'duxt.wiki.backlinksMore',
  'duxt.wiki.linkers'
];

describe('a count reads right for every number', () => {
  it('knows the messages that carry one', () => {
    const counted = packages.flatMap((pkg) =>
      [...shownIn(pkg, 'en-GB')]
        .filter(([, value]) => value.includes('{count}'))
        .map(([key]) => key)
    );
    expect(counted.sort()).toEqual(COUNTED);
  });

  it('puts no word behind it that would have to agree', () => {
    const bent = whole.flatMap((lang) => {
      const forms = new Intl.PluralRules(lang).resolvedOptions();
      const inflected = forms.pluralCategories.includes('few')
        ? /\{count\}[^\p{L}]*\p{L}/u
        : // Hindi's plural before a postposition, wrong after 1.
          lang === 'hi'
          ? /\{count\}\s+\S*ों/u
          : undefined;
      return packages.flatMap((pkg) =>
        files(pkg, lang).flatMap((file) =>
          [...keys(pkg, lang, file)]
            .filter(([, value]) => inflected?.test(value))
            .map(([key, value]) => `${lang} ${key}: ${value}`)
        )
      );
    });
    // "Others" in the feminine singular, as Arabic counts things.
    expect(bent.sort()).toEqual([
      'ar duxt.changelog.more: و{count} أخرى',
      'ar duxt.wiki.backlinksMore: {count} أخرى'
    ]);
  });

  it('is never chosen from a singular and a plural alone', () => {
    const singular = packages.flatMap((pkg) => {
      const known = shownIn(pkg, 'en-GB');
      return [...known.keys()].filter(
        (key) =>
          /\.singular[A-Z]\w*$/.test(key) &&
          !known.has(key.replace(/singular(?=[A-Z]\w*$)/, 'few'))
      );
    });
    expect(singular).toEqual([]);

    const either = /\b1\s*\?\s*(?:text\b|\$?t\(|['"`]duxt\.)/;
    expect(either.test('count === 1 ? text.singularHero : text.hero')).toBe(
      true
    );
    expect(
      [...sources('.vue'), ...sources('.ts')].filter((path) =>
        either.test(readFileSync(`${packagesDir}/${path}`, 'utf8'))
      )
    ).toEqual([]);
  });
});

describe('Japanese', () => {
  // The schema prints the label and then the value, "最小 5". A comparison ends
  // in its particle, so the label has to point at what follows it.
  it('starts no constraint with a particle that belongs to its value', () => {
    const labels = [...shownIn('duxt-api-reference', 'ja-JP')].filter(([key]) =>
      key.startsWith('duxt.openapi.constraints.')
    );
    expect(labels).not.toEqual([]);
    expect(
      labels.filter(([, value]) => /^(?:より|の|以|未満)/.test(value))
    ).toEqual([]);
  });
});

/** Every file below a package's `app/`, as a path from `packages/`. */
function sources(extension: string): string[] {
  return readdirSync(packagesDir)
    .filter((name) => existsSync(`${packagesDir}/${name}/app`))
    .flatMap((name) =>
      readdirSync(`${packagesDir}/${name}/app`, { recursive: true })
        .map((path) => `${name}/app/${String(path)}`)
        .filter((path) => path.endsWith(extension))
    )
    .sort();
}

type TemplateNode = {
  type: number;
  name?: string;
  content?: unknown;
  value?: { content: string };
  arg?: { content: string };
  exp?: { loc: { source: string } };
  props?: TemplateNode[];
  children?: TemplateNode[];
};

/** Attributes and props a reader sees or hears. */
const SPOKEN =
  /^(?:aria-(?:label|description|roledescription|valuetext|placeholder)|title|alt|placeholder|label|description|(?:.*-)?(?:label|title|text|alt|placeholder))$/;

const WORD = /\p{L}{2,}/u;

/** The words an expression writes itself; a message key is not one of them. */
function writtenIn(expression: string): string[] {
  return [...expression.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)]
    .map((match) =>
      (match[1] ?? match[2] ?? match[3]!).replace(/\$\{[^}]*\}/g, '').trim()
    )
    .filter((text) => WORD.test(text) && !/^duxt(?:\.\w+)+\.?$/.test(text));
}

/** Text a component shows or announces without asking a catalogue for it. */
function hardCoded(source: string): string[] {
  const { descriptor } = parse(source, { ignoreEmpty: false });
  const found: string[] = [];

  const visit = (node: TemplateNode) => {
    if (node.type === 2 && WORD.test(String(node.content)))
      found.push(String(node.content).trim());
    if (node.type === 5)
      found.push(
        ...writtenIn((node.content as { loc: { source: string } }).loc.source)
      );

    for (const prop of node.props ?? []) {
      if (prop.type === 6 && SPOKEN.test(prop.name!) && prop.value) {
        if (WORD.test(prop.value.content)) found.push(prop.value.content);
      } else if (
        prop.type === 7 &&
        prop.exp &&
        (prop.name === 'text' ||
          (prop.name === 'bind' && SPOKEN.test(prop.arg?.content ?? '')))
      ) {
        found.push(...writtenIn(prop.exp.loc.source));
      }
    }

    for (const child of node.children ?? []) visit(child);
  };

  if (descriptor.template?.ast)
    visit(descriptor.template.ast as unknown as TemplateNode);

  return [
    ...found,
    ...hardCodedInScript(
      `${descriptor.script?.content ?? ''}\n${descriptor.scriptSetup?.content ?? ''}`
    )
  ];
}

/** A default, a fallback or an error message written as an English phrase. */
function hardCodedInScript(source: string): string[] {
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

  return [
    ...code.matchAll(
      /(?:\b(?:title|label|description|placeholder|statusMessage|text|alt)\s*[:=]|\?\?|\|\|)\s*(?:'([^'\n]*)'|"([^"\n]*)"|`([^`$]*)`)/g
    )
  ]
    .map((match) => (match[1] ?? match[2] ?? match[3]!).trim())
    .filter((text) => /^\p{Lu}\p{Ll}+/u.test(text));
}

/**
 * What stays as written, per file. An entry nobody writes any more fails too,
 * so the list cannot outlive its reasons.
 */
const WRITTEN_AS_IS: Record<string, string[]> = {
  // Units and OpenAPI's own field names.
  'duxt-api-reference/app/components/DuxtOpenApiClient.vue': ['ms'],
  'duxt-api-reference/app/components/DuxtOpenApiParameters.vue': [
    'allowEmptyValue',
    'explode=',
    'style='
  ],
  // Names of products.
  'duxt-api-reference/app/utils/request-samples.ts': ['Guzzle', 'Laravel Http'],
  'duxt/app/components/DuxtFooter.vue': ['duxt'],
  'duxt/app/components/DuxtSidebarFoot.vue': ['duxt'],
  'duxt/app/components/content/Vimeo.vue': ['Vimeo'],
  'duxt/app/components/content/Youtube.vue': ['YouTube'],
  // The reason phrase of the response; `error.vue` shows its translation.
  'duxt/app/components/DuxtContentPage.vue': ['Page not found'],
  // Drawn code.
  'duxt/app/components/DuxtLandingFeatureArt.vue': [
    'docs',
    'extends',
    'nuxt.config.ts'
  ],
  // The preview of the card without a page. Every page passes its title.
  'duxt/app/components/OgImage/Duxt.satori.vue': ['Documentation']
};

describe('the interface says nothing outside the catalogues', () => {
  it('sees every way a component can write its own text', () => {
    const component = (template: string, script = '') =>
      `<script setup lang="ts">${script}</script><template>${template}</template>`;

    for (const [template, text] of [
      ['<span class="sr-only">Close</span>', 'Close'],
      ['<button aria-label="Toggle Sidebar" />', 'Toggle Sidebar'],
      ['<button title="Toggle Sidebar" />', 'Toggle Sidebar'],
      [`<nav :aria-label="title ?? 'Community'" />`, 'Community'],
      [`<h2>{{ title ?? 'Sidebar' }}</h2>`, 'Sidebar'],
      [`<div><p v-if="a"><b>required</b></p></div>`, 'required']
    ] as const)
      expect(hardCoded(component(template)), template).toEqual([text]);

    for (const script of [
      `createError({ statusMessage: 'Page not found' })`,
      `const label = section ?? 'Page not found'`,
      `withDefaults(defineProps<{}>(), { title: 'Page not found' })`
    ])
      expect(hardCoded(component('<div />', script)), script).toEqual([
        'Page not found'
      ]);

    expect(
      hardCoded(
        component(
          `<p :title="$t('duxt.toc.title')" class="Close">{{ open ? t('duxt.nav.open') : name }} · 3</p>`
        )
      )
    ).toEqual([]);
  });

  it('finds none in a component, a utility or a composable', () => {
    const found: Record<string, string[]> = {};
    for (const path of [...sources('.vue'), ...sources('.ts')]) {
      const source = readFileSync(`${packagesDir}/${path}`, 'utf8');
      const texts = path.endsWith('.vue')
        ? hardCoded(source)
        : hardCodedInScript(source);
      if (texts.length) found[path] = [...new Set(texts)].sort();
    }

    expect(found).toEqual(WRITTEN_AS_IS);
  });

  it('asks only for messages the catalogues have', () => {
    const known = new Set(
      packages.flatMap((pkg) =>
        files(pkg, REFERENCE).flatMap((file) => [
          ...keys(pkg, REFERENCE, file).keys()
        ])
      )
    );
    const unknown = [...sources('.vue'), ...sources('.ts')].flatMap((path) =>
      [
        ...readFileSync(`${packagesDir}/${path}`, 'utf8').matchAll(
          /\bt\(\s*'(duxt(?:\.\w+)+)'/g
        )
      ]
        .map((match) => match[1]!)
        .filter((key) => !known.has(key))
        .map((key) => `${path}: ${key}`)
    );

    expect(unknown).toEqual([]);
  });
});
