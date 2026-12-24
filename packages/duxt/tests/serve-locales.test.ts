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

/** A site that keeps i18n itself to a list. */
const limited = (
  onlyLocales: string | string[],
  locales: (Entry | string)[] = []
) => {
  const own = site(locales);
  Object.assign(own.config.i18n!, { bundle: { onlyLocales } });
  return own;
};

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

type Registration = { langDir?: string; locales?: Entry[] };

/** Everything i18n collects, strongest first: the layers, then the modules. */
async function collected(nuxt: Nuxt): Promise<Entry[]> {
  const entries = nuxt.options._layers
    .flatMap(({ config }) => (config as Layer['config']).i18n?.locales ?? [])
    .map((entry) => (typeof entry === 'string' ? { code: entry } : entry));
  await (
    nuxt.callHook as unknown as (
      name: string,
      register: (config: Registration) => void
    ) => Promise<void>
  )('i18n:registerModule', ({ langDir, locales }) => {
    if (langDir && locales) entries.push(...locales);
  });
  return entries;
}

/** What i18n makes of one locale: files lowest priority first. */
async function merged(nuxt: Nuxt, code: string) {
  const entries = (await collected(nuxt)).filter(
    (entry) => entry.code === code
  );
  return Object.assign({}, ...[...entries].reverse(), {
    language: entries[0]?.language,
    files: [...entries].reverse().flatMap(({ files }) => files ?? [])
  }) as Entry & { files: string[] };
}

/** The codes i18n routes: what it collects, through the first `onlyLocales`. */
async function routed(nuxt: Nuxt): Promise<string[]> {
  type Bundle = { bundle?: { onlyLocales?: string | string[] } };
  const only = nuxt.options._layers
    .flatMap(({ config }) => {
      const { i18n, modules } = config as {
        i18n?: Bundle;
        modules?: unknown[];
      };
      const inline = modules?.find((entry) => Array.isArray(entry));
      return [i18n, (inline as [string, Bundle] | undefined)?.[1]];
    })
    .map((holder) => holder?.bundle?.onlyLocales)
    .find((codes) => codes != null);
  const kept = [only ?? []].flat();
  const codes = new Set((await collected(nuxt)).map(({ code }) => code));
  return [...codes].filter((code) => !kept.length || kept.includes(code));
}

/** A module that hands its locales to i18n in its own setup, after duxt's. */
function register(nuxt: Nuxt, ...locales: Entry[]) {
  nuxt.hook(
    'i18n:registerModule' as never,
    ((add: (config: Registration) => void) =>
      add({ langDir: '/module', locales })) as never
  );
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

  it('fills the strings of a locale the site declares, and not its name', async () => {
    const { nuxt, call } = build([
      site([{ code: 'ja-JP', files: ['mine.json'] }]),
      core(),
      companion()
    ]);

    serveLocales(nuxt, undefined);
    await call('modules:done');

    expect(servedLocaleCodes(nuxt)).toEqual(['ja-JP', ...seven]);
    expect(await merged(nuxt, 'ja-JP')).toEqual({
      code: 'ja-JP',
      language: undefined,
      files: [
        join(root, 'core/i18n/locales/ja/duxt/nav.json'),
        join(root, 'consent/i18n/locales/ja/duxt/consent.json'),
        'mine.json'
      ]
    });
  });

  it('gives a declared right-to-left locale its direction', async () => {
    const { nuxt } = build([site([{ code: 'ar', files: ['a.json'] }]), core()]);
    serveLocales(nuxt, undefined);
    expect((await merged(nuxt, 'ar')).dir).toBe('rtl');
  });

  it('leaves a locale duxt does not ship alone', async () => {
    const { nuxt, options, call } = build([
      site([{ code: 'eo', files: ['eo.json'] }]),
      core()
    ]);
    const before = structuredClone(options);
    serveLocales(nuxt, undefined);
    await call('modules:done');
    expect(options).toEqual(before);
    expect(await merged(nuxt, 'eo')).toMatchObject({ files: ['eo.json'] });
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
    serveLocales(nuxt, undefined);
    register(nuxt, { code: 'eo' });
    await expect(call('modules:done')).resolves.toBeUndefined();
    expect(servedLocaleCodes(nuxt)).toEqual([...seven, 'eo']);
  });

  it('completes a shipped locale a module declares, below its strings', async () => {
    const { nuxt, options, call } = build([site(), core(), companion()]);
    const icons = new Set<string>();

    serveLocales(nuxt, undefined);
    register(
      nuxt,
      { code: 'ja-JP', name: 'Module', files: ['/module/ja.json'] },
      { code: 'ar', files: ['/module/ar.json'] }
    );
    await call('modules:done');
    await call('icon:clientBundleIcons', icons as never);

    expect(await merged(nuxt, 'ja-JP')).toMatchObject({
      name: 'Module',
      files: [
        join(root, 'core/i18n/locales/ja/duxt/nav.json'),
        join(root, 'consent/i18n/locales/ja/duxt/consent.json'),
        '/module/ja.json'
      ]
    });
    expect((await merged(nuxt, 'ar')).dir).toBe('rtl');
    expect(servedLocaleCodes(nuxt)).toEqual([...seven, 'ja-JP', 'ar']);
    expect(
      options.i18n.locales.find((entry) => (entry as Entry).code === 'ja-JP')
    ).toMatchObject({ name: 'Module' });
    expect([...icons]).toEqual(['flag:jp-4x3']);
  });

  it('accepts a site that turned browser detection off', async () => {
    const { nuxt, call } = build([site(), core()], {
      detectBrowserLanguage: false
    });
    serveLocales(nuxt, undefined);
    await expect(call('modules:done')).resolves.toBeUndefined();
  });
});

describe('with onlyLocales and no duxt.locales', () => {
  it('serves what i18n keeps, in every list', async () => {
    const { nuxt, options, call } = build([
      limited(['en-GB', 'ja-JP'], [{ code: 'ja-JP', files: ['mine.json'] }]),
      core(),
      companion()
    ]);

    serveLocales(nuxt, undefined);
    register(nuxt, { code: 'eo', files: ['/module/eo.json'] });
    await call('modules:done');

    expect(await routed(nuxt)).toEqual(['ja-JP', 'en-GB']);
    expect(servedLocaleCodes(nuxt)).toEqual(['ja-JP', 'en-GB']);
    expect([
      ...new Set(options.i18n.locales.map((entry) => (entry as Entry).code))
    ]).toEqual(['ja-JP', 'en-GB']);
    expect(options.icon.clientBundle.icons).toEqual([
      'flag:gb-4x3',
      'flag:jp-4x3'
    ]);
  });

  it('switches no language on that nobody declares', async () => {
    const { nuxt, call } = build([limited(['en-GB', 'it-IT']), core()]);
    serveLocales(nuxt, undefined);
    await call('modules:done');
    expect(await routed(nuxt)).toEqual(['en-GB']);
    expect(servedLocaleCodes(nuxt)).toEqual(['en-GB']);
  });

  it.each([
    ['defaultLocale', { defaultLocale: 'de-DE' }],
    ['fallbackLocale', { detectBrowserLanguage: { fallbackLocale: 'de-DE' } }]
  ])('fails on a %s it takes away', async (key, i18n) => {
    const { nuxt, call } = build([limited(['en-GB']), core()], i18n);
    serveLocales(nuxt, undefined);
    await expect(call('modules:done')).rejects.toThrow(
      new RegExp(`${key} is "de-DE".*\\(en-GB\\).*onlyLocales`)
    );
  });

  it('reads the list of the strongest layer, wherever it stands', async () => {
    const inline = layer('site', {
      modules: [['@nuxtjs/i18n', { bundle: { onlyLocales: ['de-DE'] } }]]
    });
    const weaker = core();
    Object.assign(weaker.config.i18n!, { bundle: { onlyLocales: ['en-GB'] } });
    const { nuxt, call } = build([inline, weaker], {
      defaultLocale: 'de-DE',
      detectBrowserLanguage: false
    });
    serveLocales(nuxt, undefined);
    await call('modules:done');
    expect(servedLocaleCodes(nuxt)).toEqual(['de-DE']);
  });
});

/** i18n lays the runtime config over its options, so a site's value there wins. */
describe('a default the runtime config names', () => {
  it.each([undefined, ['en-GB', 'it-IT']])(
    'has to be served with the list %j',
    async (wanted) => {
      for (const i18n of [
        { defaultLocale: 'ja-JP' },
        { detectBrowserLanguage: { fallbackLocale: 'ja-JP' } }
      ]) {
        const { nuxt, options, call } = build([site(), core()]);
        Object.assign(options, { runtimeConfig: { public: { i18n } } });
        await expect(
          (async () => {
            serveLocales(nuxt, wanted);
            await call('modules:done');
          })()
        ).rejects.toThrow(/is "ja-JP"/);
      }
    }
  );
});

describe('with duxt.locales', () => {
  it('serves exactly the named locales, in every list', async () => {
    const { nuxt, options, call } = build([site(), core(), companion()]);

    serveLocales(nuxt, ['en-GB', 'it-CH', 'ar']);
    // i18n refuses a declaration without files, and reads them before the
    // strings are registered.
    for (const entry of nuxt.options._layers.flatMap(
      ({ config }) => (config as Layer['config']).i18n?.locales ?? []
    ))
      expect(entry).toHaveProperty('files');
    expect(servedLocaleCodes(nuxt)).toEqual(['en-GB', 'ar', 'it-CH']);
    await call('modules:done');

    expect(servedLocaleCodes(nuxt)).toEqual(['en-GB', 'ar', 'it-CH']);
    expect([
      ...new Set(options.i18n.locales.map((entry) => (entry as Entry).code))
    ]).toEqual(['en-GB', 'ar', 'it-CH']);
    expect(await routed(nuxt)).toEqual(['en-GB', 'ar', 'it-CH']);
    expect(await merged(nuxt, 'it-CH')).toEqual({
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

  it('keeps explicit metadata and fills the missing language tag', async () => {
    const { nuxt, call } = build([
      site([{ code: 'ja-JP', name: 'Mine', files: ['mine.json'] }]),
      core()
    ]);

    serveLocales(nuxt, ['en-GB', 'ja-JP']);
    await call('modules:done');

    const locale = await merged(nuxt, 'ja-JP');
    expect(locale.name).toBe('Mine');
    expect(locale.language).toBe('ja-JP');
    expect(locale.files.at(-1)).toBe('mine.json');
  });

  it('stays weaker than a foreign layer extended after duxt', async () => {
    const foreign = layer(
      'foreign',
      { i18n: { locales: [{ code: 'ja-JP', files: ['foreign.json'] }] } },
      'foreign'
    );
    const { nuxt, call } = build([site(), core(), foreign]);

    serveLocales(nuxt, ['en-GB', 'ja-JP']);
    await call('modules:done');

    expect((await merged(nuxt, 'ja-JP')).files).toEqual([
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

  it('leaves a locale a module registers out unless it is named', async () => {
    const { nuxt, options, call } = build([site(), core()]);

    serveLocales(nuxt, ['en-GB']);
    register(nuxt, { code: 'eo', files: ['/module/eo.json'] });
    await call('modules:done');

    expect(await routed(nuxt)).toEqual(['en-GB']);
    expect(servedLocaleCodes(nuxt)).toEqual(['en-GB']);
    expect(options.i18n.locales.map((entry) => (entry as Entry).code)).toEqual([
      'en-GB'
    ]);
  });

  it('serves a locale a module registers once it is named', async () => {
    const { nuxt, call } = build([site(), core()]);

    serveLocales(nuxt, ['en-GB', 'eo']);
    register(nuxt, {
      code: 'eo',
      language: 'eo',
      name: 'Esperanto',
      files: ['/module/eo.json']
    });
    await call('modules:done');

    expect(await routed(nuxt)).toEqual(['en-GB', 'eo']);
    expect(servedLocaleCodes(nuxt)).toEqual(['en-GB', 'eo']);
    expect(await merged(nuxt, 'eo')).toEqual({
      code: 'eo',
      language: 'eo',
      name: 'Esperanto',
      files: ['/module/eo.json']
    });
  });

  it('completes a shipped locale a module declares, below its strings', async () => {
    const { nuxt, call } = build([site(), core(), companion()]);

    serveLocales(nuxt, ['en-GB', 'ja-JP']);
    register(nuxt, {
      code: 'ja-JP',
      name: 'Module',
      files: ['/module/ja.json']
    });
    await call('modules:done');

    expect(await merged(nuxt, 'ja-JP')).toEqual({
      code: 'ja-JP',
      language: 'ja-JP',
      name: 'Module',
      files: [
        join(root, 'core/i18n/locales/ja/duxt/nav.json'),
        join(root, 'consent/i18n/locales/ja/duxt/consent.json'),
        '/module/ja.json'
      ]
    });
  });

  it.each([
    [
      ['ja-JP', 'it-IT', 'en-GB', 'de-DE'],
      ['en-GB', 'it-IT']
    ],
    ['en-GB', ['en-GB']],
    [[], ['en-GB', 'it-IT']]
  ])('serves exactly its codes beside onlyLocales %j', async (only, wanted) => {
    const { nuxt, options, call } = build([limited(only), core()]);

    serveLocales(nuxt, wanted);
    await call('modules:done');

    expect((await routed(nuxt)).sort()).toEqual([...wanted].sort());
    expect(servedLocaleCodes(nuxt).sort()).toEqual([...wanted].sort());
    expect(
      options.i18n.locales.map((entry) => (entry as Entry).code).sort()
    ).toEqual([...wanted].sort());
  });

  it('fails where onlyLocales leaves out a language the list names', () => {
    const { nuxt } = build([limited(['en-GB']), core()], {
      detectBrowserLanguage: { fallbackLocale: 'it-IT' }
    });
    expect(() => serveLocales(nuxt, ['en-GB', 'it-IT'])).toThrow(
      /onlyLocales leaves out it-IT/
    );
  });

  it('fails on a code nobody ships or declares', async () => {
    const { nuxt, call } = build([site(), core()]);
    serveLocales(nuxt, ['en-GB', 'ja']);
    register(nuxt, { code: 'eo' });
    await expect(call('modules:done')).rejects.toThrow(
      /unknown locale in app\.config duxt\.locales: ja\. Available: .*eo.*ja-JP/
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
