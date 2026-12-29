import { readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import type { Nuxt } from '@nuxt/schema';
import { createJiti } from 'jiti';
import { findPath } from 'nuxt/kit';
import {
  servesChinese,
  type DuxtFallbackLocale
} from '../../app/utils/locale-script';
import { i18nHolders, servedLocaleCodes } from './serve-locales';

const EXTENSIONS = ['.js', '.cjs', '.mjs', '.ts', '.cts', '.mts'];

/** The `i18n.config` files of a site, strongest first, as i18n finds them. */
async function configFiles(nuxt: Nuxt): Promise<string[]> {
  const files: string[] = [];
  const own = (nuxt.options as { i18n?: { vueI18n?: string } }).i18n?.vueI18n;
  if (own && isAbsolute(own)) {
    const file = await findPath(own, { extensions: EXTENSIONS });
    if (file) files.push(file);
  }
  for (const [index, holders] of i18nHolders(nuxt).entries()) {
    if (!holders.length) continue;
    const option = (key: 'restructureDir' | 'vueI18n') =>
      holders.map((holder) => holder[key]).find((value) => value != null);
    const file = await findPath(option('vueI18n') || 'i18n.config', {
      cwd: resolve(
        nuxt.options._layers[index]!.config.rootDir,
        option('restructureDir') ?? 'i18n'
      ),
      extensions: EXTENSIONS
    });
    if (file) files.push(file);
  }
  return files;
}

type Mapping = Record<string, readonly string[]>;
const isMapping = (value: unknown): value is Mapping =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Two layers' values merged as i18n merges them, the stronger one first. */
function mergeFallbacks(
  strong: DuxtFallbackLocale | undefined,
  weak: DuxtFallbackLocale | undefined
): DuxtFallbackLocale | undefined {
  if (strong === undefined || strong === null) return weak;
  if (Array.isArray(strong) && Array.isArray(weak))
    return [...strong, ...weak] as string[];
  if (!isMapping(strong) || !isMapping(weak)) return strong;

  const merged: Record<string, readonly string[]> = { ...weak };
  for (const [code, list] of Object.entries(strong))
    merged[code] = mergeFallbacks(list, weak[code]) as readonly string[];
  return merged;
}

/**
 * The `fallbackLocale` vue-i18n runs with, for the readers outside a render.
 *
 * It is written in `i18n/i18n.config.ts`, a runtime file i18n merges from every
 * layer when it renders a page. Redirects are settled at build time, and
 * `llms.txt`, a `.md` address and the MCP server render nothing, so none of
 * them saw it, and an original in the other Chinese script answered where the
 * page showed English. The files are therefore run once here.
 *
 * ON A SITE THAT SERVES CHINESE ALONE, the one case where a guess is worse than
 * a build that stops. Any other site gets nothing and keeps what it had. The
 * warning about unread translations asks `runFallbackLocale` there itself.
 */
export async function readFallbackLocale(
  nuxt: Nuxt
): Promise<DuxtFallbackLocale | undefined> {
  if (!servesChinese(servedLocaleCodes(nuxt))) return undefined;

  return runFallbackLocale(nuxt);
}

/** The same value on any site. Throws where a file that sets it cannot run. */
export async function runFallbackLocale(
  nuxt: Nuxt
): Promise<DuxtFallbackLocale> {
  const helpers = {
    defineI18nConfig: (config: unknown) => config,
    useRuntimeConfig: () => nuxt.options.runtimeConfig
  };
  const jiti = createJiti(import.meta.url, {
    interopDefault: true,
    moduleCache: false,
    alias: nuxt.options.alias,
    virtualModules: { '#imports': helpers, '#i18n': helpers }
  });
  const globals = globalThis as Record<string, unknown>;
  const added = Object.keys(helpers).filter((name) => !(name in globals));
  for (const name of added)
    globals[name] = helpers[name as keyof typeof helpers];

  try {
    let fallback: DuxtFallbackLocale | undefined;
    for (const file of await configFiles(nuxt)) {
      // The site's own file changes the answer while it is being written.
      nuxt.options.watch.push(file);
      fallback = mergeFallbacks(fallback, await fallbackIn(file, jiti));
    }
    return fallback ?? false;
  } finally {
    for (const name of added) delete globals[name];
  }
}

async function fallbackIn(
  file: string,
  jiti: ReturnType<typeof createJiti>
): Promise<DuxtFallbackLocale | undefined> {
  try {
    const loaded = await jiti.import<unknown>(file, { default: true });
    const config = (await (typeof loaded === 'function'
      ? loaded()
      : loaded)) as { fallbackLocale?: DuxtFallbackLocale } | undefined;
    return config?.fallbackLocale;
  } catch (error) {
    // Whatever else it needs from a running app, it sets no fallback.
    if (!readFileSync(file, 'utf8').includes('fallbackLocale'))
      return undefined;
    throw new Error(
      `duxt: ${file} sets fallbackLocale and cannot be run at build time: ` +
        `${(error as Error).message}. A site that serves Chinese needs the ` +
        'value there, for its redirects, exports and the MCP server. Keep ' +
        'whatever needs the running app out of this file.',
      { cause: error }
    );
  }
}

/** What `readFallbackLocale` found, for a later step of the same build. */
export const duxtFallbackLocale = (nuxt: Nuxt) =>
  (
    nuxt.options.runtimeConfig as {
      duxt?: { fallbackLocale?: DuxtFallbackLocale };
    }
  ).duxt?.fallbackLocale;
