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
}

const codeOf = (entry: LocaleEntry) =>
  typeof entry === 'string' ? entry : entry.code;

/**
 * Every place a layer declares i18n locales, strongest first.
 *
 * PER LAYER, not the merged config: @nuxtjs/i18n collects `i18n.locales` from
 * every layer itself, and accepts them as inline module options too. Rewriting
 * `nuxt.options.i18n` alone changes a copy it never reads.
 */
function localeHolders(
  nuxt: Nuxt
): { layer: { cwd?: string }; holder: LocaleHolder }[] {
  return nuxt.options._layers.flatMap((layer) => {
    const config = layer.config as {
      i18n?: LocaleHolder;
      modules?: unknown[];
    };
    const inline = config.modules?.find(
      (entry): entry is [string, LocaleHolder] =>
        Array.isArray(entry) && entry[0] === '@nuxtjs/i18n'
    )?.[1];

    return [config.i18n, inline]
      .filter((holder): holder is LocaleHolder => Boolean(holder?.locales))
      .map((holder) => ({ layer, holder }));
  });
}

/** The codes the site serves, as `@nuxtjs/i18n` will collect them. */
export function servedLocaleCodes(nuxt: Nuxt): string[] {
  return [
    ...new Set(
      localeHolders(nuxt).flatMap(({ holder }) => holder.locales!.map(codeOf))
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

/**
 * Settle which languages the site serves, before @nuxtjs/i18n reads them.
 *
 * WITHOUT `duxt.locales` nothing is added: the site serves the layer's seven
 * and whatever it, or a layer that is not duxt's, declares itself. A non-empty
 * list serves exactly what it names.
 *
 * The strings of an opt-in locale come from this function alone. A companion
 * layer declares the seven like it always did, so installing a new companion
 * beside an older core cannot switch a language on.
 *
 * THE SITE WINS, PER KEY. duxt's files are appended to the last declaration of
 * the last layer, which is the lowest priority i18n has. A locale the site
 * declares itself therefore keeps its strings and its metadata, and duxt fills
 * what is missing — also when the declaring layer is extended after duxt.
 */
export function serveLocales(nuxt: Nuxt, wanted: string[] | undefined): void {
  const holders = localeHolders(nuxt);
  if (!holders.length) return;

  const chosen = wanted?.length ? wanted : undefined;
  const packages = nuxt.options._layers
    .filter((layer) => isDuxtPackage(packageName(layer.cwd)))
    .map((layer) => join(layer.cwd, 'i18n/locales'));

  const declared = servedLocaleCodes(nuxt);
  const available = [
    ...new Set([...declared, ...optInInterfaceLocales.map(({ code }) => code)])
  ];

  const unknown = (chosen ?? []).filter((code) => !available.includes(code));
  if (unknown.length) {
    // Rejected rather than silently dropped: a typo in a locale code would
    // otherwise present as a language simply missing from the site, with
    // nothing in the build connecting the two.
    throw new Error(
      `duxt: unknown locale${unknown.length > 1 ? 's' : ''} in app.config ` +
        `duxt.locales: ${unknown.join(', ')}. Available: ${available.join(', ')}. ` +
        'Declare it in i18n.locales to add a locale the layer does not ship.'
    );
  }

  const active = optInInterfaceLocales.filter(({ code }) =>
    (chosen ?? declared).includes(code)
  );
  const merged = (nuxt.options as { i18n?: LocaleHolder }).i18n;

  for (const locale of active) {
    // `dir` belongs to the strings: right-to-left words in a left-to-right
    // layout are broken whoever switched the language on. Name and language tag
    // reach the switcher and `hreflang`, so they need the site to ask.
    const metadata = {
      code: locale.code,
      ...(locale.dir ? { dir: locale.dir } : {}),
      ...(chosen ? { name: locale.name, language: locale.language } : {})
    };

    if (chosen) {
      // i18n keeps the FIRST declaration's `language` even when it has none.
      const first = holders
        .flatMap(({ holder }) => holder.locales!)
        .find((entry) => codeOf(entry) === locale.code);
      if (typeof first === 'object') first.language ??= locale.language;
    }

    holders.at(-1)!.holder.locales!.push({
      ...metadata,
      files: packages.flatMap((dir) =>
        interfaceMessageFiles(dir, locale.tags).map((file) => join(dir, file))
      )
    });
    if (merged?.locales && merged !== holders.at(-1)!.holder)
      merged.locales.push(metadata);
  }

  if (chosen) {
    const keep = (entry: LocaleEntry) => chosen.includes(codeOf(entry));
    for (const { holder } of holders)
      holder.locales = holder.locales!.filter(keep);
    // Redirects, the sitemap and the devtools read the merged copy.
    if (merged?.locales) merged.locales = merged.locales.filter(keep);
  }

  serveFlags(
    nuxt,
    active.map(({ code }) => code),
    chosen
  );
  checkFallbacks(nuxt, chosen);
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
  chosen: string[] | undefined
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
  const keep = new Set(chosen?.map(flagIcon));
  const flags = added
    .map(flagIcon)
    .filter((icon): icon is string => Boolean(icon));

  for (const icon of lists) {
    const bundle = icon!.clientBundle!;
    bundle.icons = [
      ...new Set([
        ...bundle.icons!.filter(
          (name) => !chosen || !name.startsWith('flag:') || keep.has(name)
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
 */
function checkFallbacks(nuxt: Nuxt, chosen: string[] | undefined): void {
  const i18n = nuxt.options.i18n as
    | {
        defaultLocale?: string;
        detectBrowserLanguage?: false | { fallbackLocale?: string };
      }
    | undefined;
  const check = (served: string[]) => {
    const list = chosen
      ? `app.config duxt.locales does not list (${served.join(', ')})`
      : `the site does not serve (${served.join(', ')})`;
    const widen = chosen
      ? 'or widen duxt.locales'
      : 'or add it to duxt.locales or i18n.locales';

    const defaultLocale = i18n?.defaultLocale;
    if (defaultLocale && !served.includes(defaultLocale)) {
      throw new Error(
        `duxt: i18n.defaultLocale is "${defaultLocale}", which ${list}. ` +
          `Set i18n.defaultLocale to one of them, ${widen}.`
      );
    }

    const detect = i18n?.detectBrowserLanguage;
    const browserFallback = detect ? detect.fallbackLocale : undefined;
    if (browserFallback && !served.includes(browserFallback)) {
      throw new Error(
        `duxt: i18n.detectBrowserLanguage.fallbackLocale is "${browserFallback}", ` +
          `which ${list}. Set it to one of them, ${widen}.`
      );
    }
  };

  if (chosen) {
    check(chosen);
    return;
  }

  // A module may still register locales of its own through i18n's hook, so the
  // served set is only known once every module has had its turn.
  nuxt.hook('modules:done', async () => {
    const registered: string[] = [];
    await (
      nuxt.callHook as unknown as (
        name: string,
        register: (config: LocaleHolder) => void
      ) => Promise<void>
    )('i18n:registerModule', ({ locales }) => {
      registered.push(...(locales ?? []).map(codeOf));
    });
    check([...new Set([...servedLocaleCodes(nuxt), ...registered])]);
  });
}
