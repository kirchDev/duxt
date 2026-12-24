import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadNuxt } from 'nuxt/kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { defaultInterfaceLocales } from '../build/config/interface-locales';
import { servedLocaleCodes } from '../build/config/serve-locales';

/**
 * What the installed @nuxtjs/i18n serves in the end.
 *
 * `serve-locales.test.ts` reads the declarations duxt leaves behind. Only i18n
 * itself can say which of them it routes and where it sends a visitor.
 */
const packageDir = fileURLToPath(new URL('..', import.meta.url));
const seven = defaultInterfaceLocales.map(({ code }) => code);
let root: string;

function write(file: string, content: string) {
  const path = join(root, file);
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, content);
}

/**
 * The values stand beside the config as data, never in its code. Every site gets
 * its own copy, since the modules change what they are given.
 */
function writeNuxtConfig(dir: string, values: Record<string, unknown>) {
  write(`${dir}/values.json`, JSON.stringify(values));
  write(
    `${dir}/nuxt.config.ts`,
    `import values from './values.json';
export default structuredClone(values);`
  );
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-locales-'));
  // Nuxt looks for i18n from the site.
  symlinkSync(join(packageDir, 'node_modules'), join(root, 'node_modules'));
  symlinkSync(join(packageDir, 'build'), join(root, 'build'));

  // A layer shaped like duxt: its seven locales, its module before i18n's.
  for (const code of [...seven, 'eo'])
    write(`core/i18n/locales/${code}.json`, '{}');
  write('core/package.json', JSON.stringify({ name: '@kirchdev/duxt' }));
  write('core/i18n/locales/it/duxt/nav.json', '{}');
  write(
    'core/duxt.ts',
    `import { serveLocales } from '../build/config/serve-locales';
export default (_options, nuxt) => serveLocales(nuxt, nuxt.options.appConfig.wanted);`
  );
  write(
    'core/module.ts',
    `export default (_options, nuxt) => nuxt.hook('i18n:registerModule', (register) =>
  register({ langDir: import.meta.dirname + '/i18n/locales', locales: [{ code: 'eo', language: 'eo', file: 'eo.json' }] }));`
  );
  writeNuxtConfig('core', {
    modules: [
      join(root, 'core/duxt.ts'),
      join(root, 'core/module.ts'),
      '@nuxtjs/i18n'
    ],
    i18n: {
      defaultLocale: 'en-GB',
      detectBrowserLanguage: { fallbackLocale: 'en-GB' },
      locales: defaultInterfaceLocales.map(({ code, language }) => ({
        code,
        language,
        file: `${code}.json`
      }))
    }
  });
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

let sites = 0;

/** The options a site hands to the browser, and the codes duxt reads. */
async function serve(
  config: Record<string, unknown>,
  wanted?: string[]
): Promise<{ routed: string[]; read: string[]; named: string[] }> {
  const dir = `site-${++sites}`;
  writeNuxtConfig(dir, {
    extends: ['../core'],
    appConfig: { wanted },
    telemetry: false,
    ...config
  });
  const nuxt = await loadNuxt({
    cwd: join(root, dir),
    overrides: { logLevel: 'silent' }
  });
  try {
    const i18n = nuxt.options.runtimeConfig.public.i18n as unknown as {
      locales: { code: string }[];
      defaultLocale: string;
      detectBrowserLanguage: false | { fallbackLocale: string };
    };
    return {
      routed: i18n.locales.map(({ code }) => code).sort(),
      read: servedLocaleCodes(nuxt).sort(),
      named: [
        i18n.defaultLocale,
        ...(i18n.detectBrowserLanguage
          ? [i18n.detectBrowserLanguage.fallbackLocale]
          : [])
      ]
    };
  } finally {
    await nuxt.close();
  }
}

const only = (...onlyLocales: string[]) => ({ bundle: { onlyLocales } });

describe('the locales @nuxtjs/i18n serves', () => {
  it.each<
    [name: string, Record<string, unknown>, string[] | undefined, string[]]
  >([
    ['nothing set', {}, undefined, [...seven, 'eo']],
    [
      'onlyLocales alone',
      { i18n: only('en-GB', 'eo') },
      undefined,
      ['en-GB', 'eo']
    ],
    ['a selection', {}, ['en-GB', 'it-IT'], ['en-GB', 'it-IT']],
    [
      'a selection inside onlyLocales',
      { i18n: only('en-GB', 'it-IT', 'de-DE') },
      ['en-GB', 'it-IT'],
      ['en-GB', 'it-IT']
    ],
    [
      'both fallbacks moved to a kept language',
      {
        i18n: {
          ...only('de-DE'),
          defaultLocale: 'de-DE',
          detectBrowserLanguage: { fallbackLocale: 'de-DE' }
        }
      },
      undefined,
      ['de-DE']
    ]
  ])('%s', async (_name, config, wanted, expected) => {
    const { routed, read, named } = await serve(config, wanted);
    expect(routed).toEqual([...expected].sort());
    // What redirects, the sitemap and the search index are built from.
    expect(read).toEqual(routed);
    for (const code of named) expect(routed).toContain(code);
  });

  it.each<[string, Record<string, unknown>, string[] | undefined, RegExp]>([
    [
      'a browser fallback onlyLocales takes away',
      {
        i18n: {
          ...only('en-GB'),
          detectBrowserLanguage: { fallbackLocale: 'de-DE' }
        }
      },
      undefined,
      /fallbackLocale is "de-DE"/
    ],
    [
      'a default onlyLocales takes away',
      { i18n: { ...only('en-GB'), defaultLocale: 'de-DE' } },
      undefined,
      /defaultLocale is "de-DE"/
    ],
    [
      'a selection onlyLocales contradicts',
      {
        i18n: {
          ...only('en-GB'),
          detectBrowserLanguage: { fallbackLocale: 'it-IT' }
        }
      },
      ['en-GB', 'it-IT'],
      /onlyLocales leaves out it-IT/
    ],
    [
      'a browser fallback outside the selection',
      { i18n: { detectBrowserLanguage: { fallbackLocale: 'de-DE' } } },
      ['en-GB', 'it-IT'],
      /fallbackLocale is "de-DE"/
    ],
    [
      'a browser fallback the runtime config overrides',
      {
        runtimeConfig: {
          public: {
            i18n: { detectBrowserLanguage: { fallbackLocale: 'ja-JP' } }
          }
        }
      },
      undefined,
      /runtimeConfig\.public\.i18n\.detectBrowserLanguage\.fallbackLocale is "ja-JP"/
    ]
  ])('refuses %s', async (_name, config, wanted, message) => {
    await expect(serve(config, wanted)).rejects.toThrow(message);
  });

  /**
   * Why duxt reads the merged options and not a site's inline ones: the layer
   * names i18n first, and Nuxt installs that entry.
   */
  it('takes no default from inline module options', async () => {
    const { named } = await serve({
      modules: [['@nuxtjs/i18n', { defaultLocale: 'ja-JP' }]]
    });
    expect(named).toEqual(['en-GB', 'en-GB']);
  });
});
