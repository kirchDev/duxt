import { createHash } from 'node:crypto';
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
import { createJiti } from 'jiti';
import { loadNuxt } from 'nuxt/kit';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFallbackLocale } from '../build/config/fallback-locale';

/**
 * The fallback duxt reads at build time, against the one the installed
 * @nuxtjs/i18n renders with: the files its own template names, merged by its
 * own runtime.
 */
const packageDir = fileURLToPath(new URL('..', import.meta.url));
let root: string;
let files: string[] = [];

function write(file: string, content: string) {
  const path = join(root, file);
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, content);
  if (/\.[mc]?[jt]s$/.test(file)) files.push(path);
}

/** A config file whose values stand beside it as data, never in its code. */
function writeConfig(file: string, code: string, values: unknown) {
  write(join(file, '../values.json'), JSON.stringify(values));
  write(file, code);
}
const NUXT_CONFIG = `import values from './values.json';
export default structuredClone(values);`;
const I18N_CONFIG = `import values from './values.json';
export default defineI18nConfig(() => structuredClone(values));`;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-fallback-'));
  symlinkSync(join(packageDir, 'node_modules'), join(root, 'node_modules'));
  vi.stubGlobal('defineI18nConfig', (config: unknown) => config);
});
afterAll(() => {
  vi.unstubAllGlobals();
  rmSync(root, { recursive: true, force: true });
});

let sites = 0;
const chinese = ['zh-CN', 'zh-TW', 'en-GB', 'de-DE'];

/** The code of an `i18n.config`, or what the usual one returns. */
type I18nConfig = string | { fallbackLocale: unknown };

interface Site {
  /** The core layer's file, if it has one. */
  core?: I18nConfig;
  /** The site's own files, by path. */
  own?: Record<string, I18nConfig>;
  i18n?: Record<string, unknown> | false;
  locales?: string[];
}

async function fallbacks({
  core,
  own = {},
  i18n = {},
  locales = chinese
}: Site) {
  const id = ++sites;
  files = [];
  const writeI18n = (file: string, content: I18nConfig) =>
    typeof content === 'string'
      ? write(file, content)
      : writeConfig(file, I18N_CONFIG, content);
  writeConfig(`core-${id}/nuxt.config.ts`, NUXT_CONFIG, {
    modules: ['@nuxtjs/i18n'],
    i18n: { defaultLocale: locales[0], locales }
  });
  if (core) writeI18n(`core-${id}/i18n/i18n.config.ts`, core);
  writeConfig(`site-${id}/nuxt.config.ts`, NUXT_CONFIG, {
    extends: [`../core-${id}`],
    telemetry: false,
    ...(i18n ? { i18n } : {})
  });
  for (const [file, content] of Object.entries(own))
    writeI18n(`site-${id}/${file}`, content);

  const nuxt = await loadNuxt({
    cwd: join(root, `site-${id}`),
    overrides: { logLevel: 'silent' }
  });
  try {
    return {
      read: await readFallbackLocale(nuxt),
      // i18n cannot run a file that needs more of the app than it has here.
      used: await rendered(nuxt).catch(() => undefined)
    };
  } finally {
    await nuxt.close();
  }
}

/** What vue-i18n is created with in the app. */
async function rendered(nuxt: Awaited<ReturnType<typeof loadNuxt>>) {
  const template = nuxt.options.build.templates.find(
    ({ filename }) => filename === 'i18n-options.mjs'
  );
  const contents = await template!.getContents!({} as never);
  const configs = /vueI18nConfigs = \[([\s\S]*?)\]/.exec(contents)![1]!;
  const jiti = createJiti(import.meta.url, {
    virtualModules: {
      '#app': {
        useNuxtApp: () => ({ runWithContext: (run: () => unknown) => run() })
      }
    }
  });
  // i18n names a file by the hash of its path.
  const byHash = new Map(
    files.map((file) => [
      createHash('sha256').update(file).digest('hex').slice(0, 8),
      file
    ])
  );
  const imports = [...configs.matchAll(/import\("[^"]*\/([\da-f]{8})"/g)].map(
    ([, hash]) =>
      () =>
        jiti.import(byHash.get(hash!)!, { default: true })
  );
  const { loadVueI18nOptions } = await jiti.import<{
    loadVueI18nOptions: (
      configs: (() => Promise<unknown>)[]
    ) => Promise<{ fallbackLocale: unknown }>;
  }>(
    join(
      packageDir,
      'node_modules/@nuxtjs/i18n/dist/runtime/shared/messages.js'
    )
  );
  return (await loadVueI18nOptions(imports)).fallbackLocale;
}

const config = (fallbackLocale: unknown) => ({ fallbackLocale });
const own = 'i18n/i18n.config.ts';

describe('the fallback a site that serves Chinese renders with', () => {
  it.each<[string, Site, unknown]>([
    ['none', {}, false],
    ['the layer’s', { core: config('en-GB') }, 'en-GB'],
    [
      'the site’s over the layer’s',
      { core: config('en-GB'), own: { [own]: config('de-DE') } },
      'de-DE'
    ],
    [
      'a site that turns it off',
      { core: config('en-GB'), own: { [own]: config(false) } },
      false
    ],
    [
      'a site’s file without one',
      { core: config('en-GB'), own: { [own]: config(null) } },
      'en-GB'
    ],
    [
      'two lists',
      { core: config(['en-GB']), own: { [own]: config(['de-DE']) } },
      ['de-DE', 'en-GB']
    ],
    [
      'two mappings',
      {
        core: config({ default: ['en-GB'], 'zh-TW': ['en-GB'] }),
        own: { [own]: config({ 'zh-TW': ['de-DE'] }) }
      },
      { default: ['en-GB'], 'zh-TW': ['de-DE', 'en-GB'] }
    ],
    [
      'a file of another name',
      {
        core: config('en-GB'),
        i18n: { vueI18n: 'words.ts' },
        own: { 'i18n/words.ts': config('de-DE') }
      },
      'de-DE'
    ],
    [
      'another folder',
      {
        i18n: { restructureDir: 'languages' },
        own: { 'languages/i18n.config.ts': config('de-DE') }
      },
      'de-DE'
    ],
    [
      'a site whose Nuxt config leaves i18n out, which i18n then passes over',
      { core: config('en-GB'), i18n: false, own: { [own]: config('de-DE') } },
      'en-GB'
    ],
    [
      'a plain object',
      { own: { [own]: `export default { fallbackLocale: 'de-DE' };` } },
      'de-DE'
    ]
  ])('%s', async (_name, site, expected) => {
    const { read, used } = await fallbacks(site);
    expect(used).toEqual(expected);
    expect(read).toEqual(expected);
  });
});

const broken = (rest: string) =>
  `export default defineI18nConfig(() => { useNuxtApp(); return { ${rest} }; });`;

it('stops the build where the value is set and cannot be read', async () => {
  await expect(
    fallbacks({ own: { [own]: broken(`fallbackLocale: 'en-GB'`) } })
  ).rejects.toThrow(/i18n\.config\.ts sets fallbackLocale and cannot be run/);
});

it('reads past a file that needs the app and sets no fallback', async () => {
  const { read } = await fallbacks({
    core: config('en-GB'),
    own: { [own]: broken('legacy: false') }
  });
  expect(read).toBe('en-GB');
});

it('runs nothing on a site without Chinese', async () => {
  const { read } = await fallbacks({
    locales: ['en-GB', 'de-DE'],
    core: config('en-GB')
  });
  expect(read).toBeUndefined();
});
