import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Nuxt } from '@nuxt/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  defaultInterfaceLocales,
  flagIcon,
  interfaceLocales
} from '../build/config/interface-locales';
import { servedLocaleCodes, serveLocales } from '../build/config/serve-locales';

type Entry = {
  code: string;
  language?: string;
  name?: string;
  dir?: string;
  files?: string[];
};
type Layer = {
  cwd: string;
  config: {
    i18n?: { langDir?: string; locales?: (Entry | string)[] };
    icon?: { clientBundle: { icons: string[] } };
    modules?: unknown[];
  };
};

const seven = defaultInterfaceLocales.map(({ code }) => code);
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-locales-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function layer(
  dir: string,
  config: Layer['config'],
  name?: string,
  messages: string[] = []
): Layer {
  const cwd = join(root, dir);
  mkdirSync(cwd, { recursive: true });
  if (name) writeFileSync(join(cwd, 'package.json'), JSON.stringify({ name }));
  for (const file of messages) {
    mkdirSync(join(cwd, 'i18n/locales', file, '..'), { recursive: true });
    writeFileSync(join(cwd, 'i18n/locales', file), '{}');
  }
  return { cwd, config };
}

const core = () =>
  layer(
    'core',
    {
      i18n: {
        langDir: 'locales',
        locales: defaultInterfaceLocales.map(({ code, language, name }) => ({
          code,
          language,
          name,
          files: [`${code}.json`]
        }))
      },
      icon: { clientBundle: { icons: seven.map((code) => flagIcon(code)!) } }
    },
    '@kirchdev/duxt',
    [
      'it/duxt/nav.json',
      'it-CH/duxt/nav.json',
      'ja/duxt/nav.json',
      'ar/duxt/nav.json'
    ]
  );
const companion = () =>
  layer(
    'consent',
    {
      i18n: {
        locales: seven.map((code) => ({ code, files: [`${code}.json`] }))
      }
    },
    '@kirchdev/duxt-consent',
    ['it/duxt/consent.json', 'ja/duxt/consent.json']
  );
const site = (locales?: (Entry | string)[]) =>
  layer('site', locales ? { i18n: { locales } } : {}, 'site');

function build(
  layers: Layer[],
  i18n: {
    defaultLocale?: string;
    detectBrowserLanguage?: false | { fallbackLocale?: string };
  } = {}
) {
  const hooks: Record<string, ((...args: never[]) => unknown)[]> = {};
  const options = {
    _layers: layers,
    i18n: {
      defaultLocale: 'en-GB',
      detectBrowserLanguage: { fallbackLocale: 'en-GB' },
      locales: layers.flatMap(({ config }) => config.i18n?.locales ?? []),
      ...i18n
    },
    icon: {
      clientBundle: {
        icons: layers.flatMap(
          ({ config }) => config.icon?.clientBundle.icons ?? []
        )
      }
    }
  };
  const nuxt = {
    options,
    hook: (name: string, handler: (...args: never[]) => unknown) =>
      (hooks[name] ??= []).push(handler),
    callHook: async (name: string, ...args: never[]) => {
      for (const handler of hooks[name] ?? []) await handler(...args);
    }
  };
  return { nuxt: nuxt as unknown as Nuxt, options, call: nuxt.callHook };
}

/** What i18n makes of the declarations: files lowest priority first. */
function merged(nuxt: Nuxt, code: string): Entry & { files: string[] } {
  const entries = nuxt.options._layers.flatMap(({ config }) =>
    ((config as Layer['config']).i18n?.locales ?? []).filter(
      (entry): entry is Entry =>
        typeof entry === 'object' && entry.code === code
    )
  );
  return Object.assign({}, ...[...entries].reverse(), {
    language: entries[0]?.language,
    files: [...entries].reverse().flatMap(({ files }) => files ?? [])
  }) as Entry & { files: string[] };
}

describe('the locale registry', () => {
  it('ships forty locales, seven of them by default', () => {
    expect(interfaceLocales).toHaveLength(40);
    expect(new Set(interfaceLocales.map(({ code }) => code)).size).toBe(40);
    expect(seven).toEqual([
      'en-GB',
      'en-US',
      'de-DE',
      'es-ES',
      'fr-FR',
      'pt-PT',
      'pt-BR'
    ]);
  });

  it('marks exactly Arabic and Hebrew as right-to-left', () => {
    expect(
      interfaceLocales
        .filter(({ dir }) => dir === 'rtl')
        .map(({ code }) => code)
    ).toEqual(['ar', 'he-IL']);
  });

  it('gives a flag to a region and none to Arabic', () => {
    expect(flagIcon('he-IL')).toBe('flag:il-4x3');
    expect(flagIcon('ar')).toBeUndefined();
  });
});

describe('without duxt.locales', () => {
  it.each([undefined, []])('changes no declaration for %j', (wanted) => {
    const layers = [site(), core(), companion()];
    const { nuxt, options } = build(layers);
    const before = structuredClone(options);

    serveLocales(nuxt, wanted);

    expect(options).toEqual(before);
    expect(servedLocaleCodes(nuxt)).toEqual(seven);
  });

  it('fills the strings of a locale the site declares, and not its name', () => {
    const { nuxt } = build([
      site([{ code: 'ja-JP', files: ['mine.json'] }]),
      core(),
      companion()
    ]);

    serveLocales(nuxt, undefined);

    expect(servedLocaleCodes(nuxt)).toEqual(['ja-JP', ...seven]);
    expect(merged(nuxt, 'ja-JP')).toEqual({
      code: 'ja-JP',
      language: undefined,
      files: [
        join(root, 'core/i18n/locales/ja/duxt/nav.json'),
        join(root, 'consent/i18n/locales/ja/duxt/consent.json'),
        'mine.json'
      ]
    });
  });

  it('gives a declared right-to-left locale its direction', () => {
    const { nuxt } = build([site([{ code: 'ar', files: ['a.json'] }]), core()]);
    serveLocales(nuxt, undefined);
    expect(merged(nuxt, 'ar').dir).toBe('rtl');
  });

  it('leaves a locale duxt does not ship alone', () => {
    const { nuxt, options } = build([
      site([{ code: 'eo', files: ['eo.json'] }]),
      core()
    ]);
    const before = structuredClone(options);
    serveLocales(nuxt, undefined);
    expect(options).toEqual(before);
  });

  it.each([
    ['defaultLocale', { defaultLocale: 'ja-JP' }],
    ['fallbackLocale', { detectBrowserLanguage: { fallbackLocale: 'ja-JP' } }]
  ])('fails on a %s nobody serves', async (key, i18n) => {
    const { nuxt, call } = build([site(), core()], i18n);
    serveLocales(nuxt, undefined);
    await expect(call('modules:done')).rejects.toThrow(
      new RegExp(`${key} is "ja-JP"`)
    );
  });

  it('accepts a default a module registers through i18n', async () => {
    const { nuxt, call } = build([site(), core()], { defaultLocale: 'eo' });
    nuxt.hook(
      'i18n:registerModule' as never,
      ((register: (config: unknown) => void) =>
        register({ langDir: '/x', locales: [{ code: 'eo' }] })) as never
    );
    serveLocales(nuxt, undefined);
    await expect(call('modules:done')).resolves.toBeUndefined();
  });

  it('accepts a site that turned browser detection off', async () => {
    const { nuxt, call } = build([site(), core()], {
      detectBrowserLanguage: false
    });
    serveLocales(nuxt, undefined);
    await expect(call('modules:done')).resolves.toBeUndefined();
  });
});

describe('with duxt.locales', () => {
  it('serves exactly the named locales, in every list', () => {
    const { nuxt, options } = build([site(), core(), companion()]);

    serveLocales(nuxt, ['en-GB', 'it-CH', 'ar']);

    expect(servedLocaleCodes(nuxt)).toEqual(['en-GB', 'ar', 'it-CH']);
    expect([
      ...new Set(options.i18n.locales.map((entry) => (entry as Entry).code))
    ]).toEqual(['en-GB', 'ar', 'it-CH']);
    expect(merged(nuxt, 'it-CH')).toEqual({
      code: 'it-CH',
      language: 'it-CH',
      name: 'Italiano (Svizzera)',
      files: [
        join(root, 'core/i18n/locales/it/duxt/nav.json'),
        join(root, 'core/i18n/locales/it-CH/duxt/nav.json'),
        join(root, 'consent/i18n/locales/it/duxt/consent.json')
      ]
    });
    expect(options.icon.clientBundle.icons).toEqual([
      'flag:gb-4x3',
      'flag:ch-4x3'
    ]);
  });

  it('keeps explicit metadata and fills the missing language tag', () => {
    const { nuxt } = build([
      site([{ code: 'ja-JP', name: 'Mine', files: ['mine.json'] }]),
      core()
    ]);

    serveLocales(nuxt, ['en-GB', 'ja-JP']);

    const locale = merged(nuxt, 'ja-JP');
    expect(locale.name).toBe('Mine');
    expect(locale.language).toBe('ja-JP');
    expect(locale.files.at(-1)).toBe('mine.json');
  });

  it('stays weaker than a foreign layer extended after duxt', () => {
    const foreign = layer(
      'foreign',
      { i18n: { locales: [{ code: 'ja-JP', files: ['foreign.json'] }] } },
      'foreign'
    );
    const { nuxt } = build([site(), core(), foreign]);

    serveLocales(nuxt, ['en-GB', 'ja-JP']);

    expect(merged(nuxt, 'ja-JP').files).toEqual([
      join(root, 'core/i18n/locales/ja/duxt/nav.json'),
      'foreign.json'
    ]);
  });

  it('reads locales passed to i18n as inline module options', () => {
    const inline = layer('site', {
      modules: [['@nuxtjs/i18n', { locales: [{ code: 'eo' }] }]]
    });
    const { nuxt } = build([inline, core()]);

    serveLocales(nuxt, ['en-GB', 'eo']);

    expect(servedLocaleCodes(nuxt)).toEqual(['eo', 'en-GB']);
  });

  it('fails on a code nobody ships or declares', () => {
    const { nuxt } = build([site(), core()]);
    expect(() => serveLocales(nuxt, ['en-GB', 'ja'])).toThrow(
      /unknown locale in app\.config duxt\.locales: ja\. Available: .*ja-JP/
    );
  });

  it('fails on a default or browser fallback outside the list', () => {
    expect(() => serveLocales(build([site(), core()]).nuxt, ['it-IT'])).toThrow(
      /defaultLocale is "en-GB"/
    );
    expect(() =>
      serveLocales(build([site(), core()], { defaultLocale: 'it-IT' }).nuxt, [
        'it-IT'
      ])
    ).toThrow(/fallbackLocale is "en-GB"/);
  });
});
