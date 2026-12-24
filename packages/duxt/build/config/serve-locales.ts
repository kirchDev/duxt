import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Nuxt } from '@nuxt/schema';
import {
  flagIcon,
  interfaceMessageFiles,
  optInInterfaceLocales
} from './interface-locales';

/** One entry of an i18n `locales` array, as a layer may write it. */
type LocaleEntry =
  | string
  | {
      code: string;
      language?: string;
      name?: string;
      dir?: string;
      files?: unknown;
    };

interface LocaleHolder {
  locales?: LocaleEntry[];
  bundle?: { onlyLocales?: string | string[] };
  restructureDir?: string;
  vueI18n?: string;
}

const codeOf = (entry: LocaleEntry) =>
  typeof entry === 'string' ? entry : entry.code;

/**
 * Every place a layer configures i18n, strongest first.
 *
 * PER LAYER, not the merged config: @nuxtjs/i18n collects `i18n.locales` from
 * every layer itself, and accepts them as inline module options too. Rewriting
 * `nuxt.options.i18n` alone changes a copy it never reads.
 */
export function i18nHolders(nuxt: Nuxt): LocaleHolder[][] {
  return nuxt.options._layers.map((layer) => {
    const config = layer.config as {
      i18n?: LocaleHolder;
      modules?: unknown[];
    };
    const inline = config.modules?.find(
      (entry): entry is [string, LocaleHolder] =>
        Array.isArray(entry) && entry[0] === '@nuxtjs/i18n'
    )?.[1];

    return [config.i18n, inline].filter((holder): holder is LocaleHolder =>
      Boolean(holder)
    );
  });
}

/** The holders that declare locales. */
const localeHolders = (nuxt: Nuxt) =>
  i18nHolders(nuxt)
    .flat()
    .filter((holder) => Boolean(holder.locales));

/**
 * The codes `i18n.bundle.onlyLocales` keeps, or nothing where it keeps all.
 *
 * As i18n reads it: the strongest layer that sets it decides alone, a layer's
 * config and its inline options are one list, and an empty list is no list.
 */
function onlyLocales(nuxt: Nuxt): string[] | undefined {
  const set = i18nHolders(nuxt)
    .map((holders) => {
      const [first, second] = holders
        .map(({ bundle }) => bundle?.onlyLocales)
        .filter((codes) => codes != null);
      return Array.isArray(first) && Array.isArray(second)
        ? [...first, ...second]
        : first;
    })
    .find((codes) => codes != null);
  const codes = [set ?? []].flat();
  return codes.length ? codes : undefined;
}

/** The codes the site serves, as `@nuxtjs/i18n` will collect them. */
export function servedLocaleCodes(nuxt: Nuxt): string[] {
  return [
    ...new Set(
      localeHolders(nuxt).flatMap(({ locales }) => locales!.map(codeOf))
    )
  ];
}

function packageName(dir: string | undefined): string | undefined {
  try {
    return (
      JSON.parse(readFileSync(join(dir!, 'package.json'), 'utf8')) as {
        name?: string;
      }
    ).name;
  } catch {
    return undefined;
  }
}

const isDuxtPackage = (name: string | undefined) =>
  name === '@kirchdev/duxt' || Boolean(name?.startsWith('@kirchdev/duxt-'));

/** What a module hands to `i18n:registerModule`. */
interface LocaleRegistration extends LocaleHolder {
  langDir?: string;
}

/**
 * The locales modules register through i18n's hook, without their files.
 *
 * i18n reads a registration only with a `langDir` and a list, and the first one
 * to name a key of a locale decides it.
 */
async function registeredLocales(
  nuxt: Nuxt
): Promise<Map<string, Exclude<LocaleEntry, string>>> {
  const registered = new Map<string, Exclude<LocaleEntry, string>>();
  await (
    nuxt.callHook as unknown as (
      name: string,
      register: (config: LocaleRegistration) => void
    ) => Promise<void>
  )('i18n:registerModule', ({ langDir, locales }) => {
    if (!langDir) return;
    for (const entry of locales ?? []) {
      const {
        file: _file,
        files: _files,
        ...metadata
      } = typeof entry === 'string'
        ? { code: entry, language: entry }
        : (entry as Exclude<LocaleEntry, string> & { file?: unknown });
      registered.set(metadata.code, {
        ...metadata,
        ...registered.get(metadata.code)
      });
    }
  });
  return registered;
}

/**
 * Settle which languages the site serves, before @nuxtjs/i18n reads them.
 *
 * WITHOUT `duxt.locales` nothing is added: the site serves the layer's seven
 * and whatever it, a module, or a layer that is not duxt's, declares itself,
 * less what `i18n.bundle.onlyLocales` leaves out. A non-empty list serves
 * exactly what it names, and an `onlyLocales` that contradicts it fails.
 *
 * The strings of an opt-in locale come from this function alone. A companion
 * layer declares the seven like it always did, so installing a new companion
 * beside an older core cannot switch a language on.
 *
 * THE SITE WINS, PER KEY. duxt's files are registered through i18n's own hook,
 * after every other module: the lowest priority i18n has. A locale the site, a
 * layer or a module declares therefore keeps its strings and its metadata, and
 * duxt fills what is missing.
 *
 * TWO STEPS, because modules register their locales in their own setup, after
 * this one. What the config files declare is settled at once, so that every
 * later module reads it. Registrations are settled in `modules:done`, which
 * runs here before it runs in i18n.
 */
export function serveLocales(nuxt: Nuxt, wanted: string[] | undefined): void {
  const holders = localeHolders(nuxt);
  if (!holders.length) return;

  const chosen = wanted?.length ? wanted : undefined;
  const only = onlyLocales(nuxt);
  checkOnly(chosen, only);
  // Every later module reads the declarations, and none of them knows the
  // option: what i18n would drop at the end is dropped here at the start.
  const kept = chosen ?? only;
  const serves = (code: string) => !kept || kept.includes(code);
  const packages = nuxt.options._layers
    .filter((layer) => isDuxtPackage(packageName(layer.cwd)))
    .map((layer) => join(layer.cwd, 'i18n/locales'));
  const declared = servedLocaleCodes(nuxt);
  const merged = (nuxt.options as { i18n?: LocaleHolder }).i18n;

  /** The entries this function wrote, per code: always the weakest ones. */
  const own = new Map<string, Exclude<LocaleEntry, string>[]>();
  const write = (metadata: Exclude<LocaleEntry, string>) => {
    // i18n refuses an entry without files. Its files are registered below.
    const entry = { ...metadata, files: [] };
    const last = holders.at(-1)!;
    const entries = [entry];
    last.locales!.push(entry);
    if (merged?.locales && merged !== last) {
      entries.push({ ...entry });
      merged.locales.push(entries[1]!);
    }
    own.set(entry.code, entries);
  };
  const activate = (codes: readonly string[]) => {
    const active = optInInterfaceLocales.filter(
      ({ code }) => codes.includes(code) && !own.has(code)
    );
    for (const locale of active) {
      if (chosen) {
        // i18n keeps the FIRST declaration's `language` even when it has none.
        const first = holders
          .flatMap(({ locales }) => locales!)
          .find((entry) => codeOf(entry) === locale.code);
        if (typeof first === 'object') first.language ??= locale.language;
      }
      // `dir` belongs to the strings: right-to-left words in a left-to-right
      // layout are broken whoever switched the language on. Name and language
      // tag reach the switcher and `hreflang`, so they need the site to ask.
      write({
        code: locale.code,
        ...(locale.dir ? { dir: locale.dir } : {}),
        ...(chosen ? { name: locale.name, language: locale.language } : {})
      });
    }
    return active.map(({ code }) => code);
  };

  const active = activate(chosen ?? declared.filter(serves));

  if (kept) {
    const keep = (entry: LocaleEntry) => serves(codeOf(entry));
    for (const holder of holders) holder.locales = holder.locales!.filter(keep);
    // Redirects, the sitemap and the devtools read the merged copy.
    if (merged?.locales) merged.locales = merged.locales.filter(keep);
  }
  const check = (served: string[]) =>
    checkFallbacks(
      nuxt,
      served,
      chosen ? 'chosen' : only ? 'only' : 'declared'
    );
  if (chosen) {
    onlyServe(nuxt, chosen);
    check(chosen);
  }
  serveFlags(nuxt, active, kept);

  nuxt.hook('modules:done', async () => {
    const registered = await registeredLocales(nuxt);
    const codes = [...registered.keys()];
    if (chosen) checkKnown(chosen, [...declared, ...codes]);

    const late = activate(
      chosen
        ? []
        : codes.filter((code) => serves(code) && !declared.includes(code))
    );
    for (const [code, metadata] of registered) {
      if (!serves(code)) continue;
      const entries = own.get(code);
      if (entries) for (const entry of entries) Object.assign(entry, metadata);
      else if (!declared.includes(code)) write(metadata);
    }
    check(servedLocaleCodes(nuxt));

    // @nuxt/icon has read its list by now. This hook is its late way in.
    const flags = late
      .map(flagIcon)
      .filter((icon): icon is string => Boolean(icon));
    if (flags.length)
      nuxt.hook('icon:clientBundleIcons', (icons) => {
        for (const icon of flags) icons.add(icon);
      });

    const locales = optInInterfaceLocales
      .filter(({ code }) => own.has(code))
      .map(({ code, tags }) => ({
        code,
        files: packages.flatMap((dir) =>
          interfaceMessageFiles(dir, tags).map((file) => join(dir, file))
        )
      }));
    if (locales.length && packages.length)
      nuxt.hook('i18n:registerModule', (register) =>
        register({ langDir: packages[0]!, locales } as never)
      );
  });
}

/**
 * Keep i18n itself to the list.
 *
 * Filtering the declarations cannot reach a module: it hands its locales to
 * i18n directly. `bundle.onlyLocales` is applied after they are merged. Set in
 * every place it can stand, because i18n reads the first one it finds.
 */
function onlyServe(nuxt: Nuxt, chosen: string[]): void {
  for (const holder of i18nHolders(nuxt).flat())
    holder.bundle = { ...holder.bundle, onlyLocales: chosen };
}

/** A language one list names and the other leaves out has no right answer. */
function checkOnly(
  chosen: string[] | undefined,
  only: string[] | undefined
): void {
  const missing = only && chosen?.filter((code) => !only.includes(code));
  if (!missing?.length) return;

  throw new Error(
    `duxt: i18n.bundle.onlyLocales leaves out ${missing.join(', ')}, which ` +
      'app.config duxt.locales names. Remove onlyLocales, or name the same ' +
      'locales in both.'
  );
}

/** Every named code is one duxt ships, or one the site or a module declares. */
function checkKnown(chosen: string[], declared: string[]): void {
  const available = [
    ...new Set([...declared, ...optInInterfaceLocales.map(({ code }) => code)])
  ];
  const unknown = chosen.filter((code) => !available.includes(code));
  if (!unknown.length) return;

  // Rejected rather than silently dropped: a typo in a locale code would
  // otherwise present as a language simply missing from the site, with
  // nothing in the build connecting the two.
  throw new Error(
    `duxt: unknown locale${unknown.length > 1 ? 's' : ''} in app.config ` +
      `duxt.locales: ${unknown.join(', ')}. Available: ${available.join(', ')}. ` +
      'Declare it in i18n.locales to add a locale the layer does not ship.'
  );
}

/**
 * The switcher's flags, for the languages that are served and no others.
 *
 * The switcher names them at runtime, so the icon scanner cannot see them, and
 * a flag that is not bundled is fetched after hydration.
 */
function serveFlags(
  nuxt: Nuxt,
  added: string[],
  kept: string[] | undefined
): void {
  type Icons = { clientBundle?: { icons?: string[] } } | undefined;
  const lists = new Set(
    [
      ...nuxt.options._layers.map(
        (layer) => (layer.config as { icon?: Icons }).icon
      ),
      (nuxt.options as { icon?: Icons }).icon
    ].filter((icon) => Boolean(icon?.clientBundle?.icons))
  );
  const keep = new Set(kept?.map(flagIcon));
  const flags = added
    .map(flagIcon)
    .filter((icon): icon is string => Boolean(icon));

  for (const icon of lists) {
    const bundle = icon!.clientBundle!;
    bundle.icons = [
      ...new Set([
        ...bundle.icons!.filter(
          (name) => !kept || !name.startsWith('flag:') || keep.has(name)
        ),
        ...flags
      ])
    ];
  }
}

/**
 * Both fallbacks have to be languages the site serves.
 *
 * `detectBrowserLanguage.fallbackLocale` decides where a visitor landing on `/`
 * is sent. It is nested, and defu merges nested objects key by key: a consumer
 * setting `i18n: { defaultLocale: 'de-DE' }` does NOT displace the layer's
 * `en-GB` there. Narrow `duxt.locales` to exclude it and the site stops serving
 * that language while still redirecting root visitors to it — nothing throws,
 * and the page is empty.
 *
 * `runtimeConfig.public.i18n` can name both as well, and i18n lays it OVER its
 * options. The routes are still built from the option, so an overridden default
 * has to be served too.
 */
function checkFallbacks(
  nuxt: Nuxt,
  served: string[],
  by: 'chosen' | 'only' | 'declared'
): void {
  type Fallbacks = {
    defaultLocale?: string;
    detectBrowserLanguage?: false | { fallbackLocale?: string | null };
  };
  const i18n = nuxt.options.i18n as Fallbacks | undefined;
  const runtime = (
    nuxt.options.runtimeConfig as { public?: { i18n?: Fallbacks } } | undefined
  )?.public?.i18n;
  const list =
    by === 'chosen'
      ? `app.config duxt.locales does not list (${served.join(', ')})`
      : `the site does not serve (${served.join(', ')})`;
  const widen = {
    chosen: 'or widen duxt.locales',
    only: 'or add it to i18n.bundle.onlyLocales',
    declared: 'or add it to duxt.locales or i18n.locales'
  }[by];

  for (const [key, defaultLocale] of [
    ['i18n.defaultLocale', i18n?.defaultLocale],
    ['runtimeConfig.public.i18n.defaultLocale', runtime?.defaultLocale]
  ] as const)
    if (defaultLocale && !served.includes(defaultLocale))
      throw new Error(
        `duxt: ${key} is "${defaultLocale}", which ${list}. ` +
          `Set it to one of them, ${widen}.`
      );

  const detect = runtime?.detectBrowserLanguage ?? i18n?.detectBrowserLanguage;
  if (!detect) return;
  const overridden = runtime?.detectBrowserLanguage
    ? runtime.detectBrowserLanguage.fallbackLocale
    : undefined;
  const browserFallback =
    overridden ??
    (i18n?.detectBrowserLanguage
      ? i18n.detectBrowserLanguage.fallbackLocale
      : undefined);
  if (browserFallback && !served.includes(browserFallback))
    throw new Error(
      `duxt: ${overridden == null ? '' : 'runtimeConfig.public.'}i18n.detectBrowserLanguage.fallbackLocale ` +
        `is "${browserFallback}", which ${list}. Set it to one of them, ${widen}.`
    );
}
