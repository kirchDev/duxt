/**
 * Which locales are the same language to a READER.
 *
 * Everywhere else the language is the part before the first dash: `pt-BR`
 * reads `pt-PT` before it gives up on Portuguese. Chinese is the exception.
 * `zh-CN` and `zh-TW` share that part and are written in two scripts, so a
 * fallback between them hands a reader the wrong one. Every automatic fallback
 * in the layer goes through this file, which is what keeps them apart in all of
 * them.
 *
 * BREAKING SINCE 0.29.0. Until 0.28.0 the two scripts did stand in for each
 * other, so a `zh-TW` site could file its text under bare `zh`. That text now
 * counts as Simplified, so the site no longer reads it as its own: it belongs
 * under `zh-Hant` or `zh-TW`, folders, `locales` entries and label keys alike.
 * The steps for a site are in `skills/upgrade-duxt/upgrades/0.29.0.md`.
 *
 * Imports nothing: `build/sources/sources-resolve.ts` reads it, and that module
 * is loaded by a site's `app.config.ts`.
 */
const base = (code: string) => code.split('-')[0]!.toLowerCase();

/**
 * The script a Chinese locale is written in, or nothing for another language.
 *
 * Read from Unicode's likely subtags rather than from a list of regions: bare
 * `zh` is Simplified, `zh-TW`, `zh-HK` and `zh-MO` are Traditional, and a code
 * that names its script is believed.
 */
export function chineseScript(code: string): 'Hans' | 'Hant' | undefined {
  if (base(code) !== 'zh') return undefined;

  try {
    return new Intl.Locale(code).maximize().script === 'Hant' ? 'Hant' : 'Hans';
  } catch {
    // Not a well-formed tag. A route segment may be anything.
    return /-(hant|tw|hk|mo)\b/i.test(code) ? 'Hant' : 'Hans';
  }
}

/** Both are Chinese, and a reader of one was not served by the other. */
export function otherChineseScript(a: string, b: string): boolean {
  const script = chineseScript(a);
  const other = chineseScript(b);

  return Boolean(script && other && script !== other);
}

/** Whether a site has readers this file's rule is about. */
export function servesChinese(codes: readonly string[]): boolean {
  return codes.some((code) => chineseScript(code) !== undefined);
}

/** One language, and for Chinese one script. */
export function sameLanguage(a: string, b: string): boolean {
  return base(a) === base(b) && !otherChineseScript(a, b);
}

/**
 * The codes a folder or a record may use for a locale's language as a whole.
 *
 * `de-DE` reads a `de` tree. `zh-TW` reads `zh-Hant` and never `zh`, which is
 * Simplified.
 */
export function languageCodes(code: string): string[] {
  const script = chineseScript(code);
  if (!script) return [code.split('-')[0]!];

  return script === 'Hant' ? ['zh-Hant'] : ['zh-Hans', 'zh'];
}

/**
 * Whether a reader is shown a page in a language they did not ask for.
 *
 * `delivered` is the locale of the source that answered, `asked` the reader's.
 * Compared by LANGUAGE, not by code: a `de/` folder serves `de-DE`, and a reader
 * there is not looking at a foreign language just because the folder names no
 * region.
 *
 * A site that declares no translations serves every language the same pages by
 * design, and says nothing about it. The other Chinese script is the exception
 * there too: a Traditional reader of a Simplified-only site has to be told.
 */
export function isUntranslated(
  delivered: string | undefined,
  asked: string,
  translates: boolean
): boolean {
  if (delivered && otherChineseScript(delivered, asked)) return true;

  return translates && (!delivered || !sameLanguage(delivered, asked));
}

/**
 * The sources of a chain whose text can stand inside a text in `locale`.
 *
 * For what is delivered without a notice. A source that names no language is
 * kept: nothing says it is in the other script.
 */
export function readableSources<T extends { locale?: string }>(
  sources: readonly T[],
  locale: string
): T[] {
  return sources.filter(
    (source) => !source.locale || !otherChineseScript(source.locale, locale)
  );
}

/**
 * The sources a block on a page is read from.
 *
 * `delivered` is the locale the page itself came from, absent before one did.
 * The READER decides, not only the page: English reads beside either script, so
 * a page that fell back to it says nothing about who is looking at it. A block
 * in the other Chinese script is for the one page whose notice covers it, an
 * original in that script.
 */
export function includableSources<T extends { locale?: string }>(
  sources: readonly T[],
  reader: string,
  delivered: string | undefined
): T[] {
  const beside = readableSources(sources, delivered ?? reader);

  return delivered && otherChineseScript(delivered, reader)
    ? beside
    : readableSources(beside, reader);
}

/**
 * The sources whose titles a tree built from the original wears, best first.
 *
 * The best one alone, except where the original is in the other Chinese script.
 * An untranslated entry keeps the original's title, which is the wrong script
 * for every page the reader gets in a language between the two, so each of
 * those languages is asked first.
 */
export function titleSources<
  T extends { locale?: string; isDefaultLocale?: boolean }
>(chain: readonly T[], reader: string): T[] {
  const original = chain.find((source) => source.isDefaultLocale);
  const between =
    original?.locale && otherChineseScript(original.locale, reader)
      ? chain.filter((source) => source !== original)
      : [];

  return between.length ? between : chain.slice(0, 1);
}

/** `fallbackLocale` in every form vue-i18n takes it. */
export type DuxtFallbackLocale =
  | string
  | readonly string[]
  | Readonly<Record<string, readonly string[]>>
  | false
  | null;

/** The configured fallbacks of one locale, in order, as plain codes. */
export function configuredFallbacks(
  locale: string | undefined,
  fallback: DuxtFallbackLocale | undefined
): string[] {
  if (!fallback) return [];

  const list =
    typeof fallback === 'string'
      ? [fallback]
      : Array.isArray(fallback)
        ? (fallback as readonly string[])
        : [
            ...((fallback as Record<string, readonly string[]>)[locale ?? ''] ??
              []),
            ...((fallback as Record<string, readonly string[]>).default ?? [])
          ];

  // A trailing `!` is vue-i18n's way to stop its own `de-DE` → `de` step.
  return list
    .map((code) => code.replace(/!$/, ''))
    .filter((code) => !locale || !otherChineseScript(locale, code));
}

/** The language every string exists in, or the site's own where it is not served. */
export function duxtLastLocale(
  codes: readonly string[],
  defaultLocale: string | undefined
): string | undefined {
  return codes.includes('en-GB') ? 'en-GB' : defaultLocale || undefined;
}

/** What vue-i18n calls for the locales a string is looked up in. */
export type DuxtLocaleFallbacker<Context = unknown, Fallback = unknown> = (
  context: Context,
  fallback: Fallback,
  start: string
) => string[];

/**
 * vue-i18n's locale fallbacker, with the two Chinese scripts kept apart.
 *
 * THE FINISHED CHAIN IS FILTERED, not the configured value. vue-i18n adds steps
 * of its own: it shortens `zh-TW` to `zh`, which is Simplified, and it follows
 * the entry of every locale it passes, so `zh-TW` can reach `zh-CN` through
 * German. Only the whole chain says what a reader ends up with, and a rule on
 * the option cannot give a locale two entries, one per reader.
 *
 * A Chinese reader keeps the other locales of their script, and ends at `last`
 * unless the site switched its fallback off. A chain that starts anywhere else
 * is vue-i18n's own.
 */
export function scriptSafeFallbacker<Context, Fallback>(
  fallbacker: DuxtLocaleFallbacker<Context, Fallback>,
  codes: readonly string[],
  last: string | undefined
): DuxtLocaleFallbacker<Context, Fallback> {
  // vue-i18n hands out the same array for the same fallback and start, and asks
  // for it on every string.
  const safe = new WeakMap<string[], string[]>();

  return (context, fallback, start) => {
    const chain = fallbacker(context, fallback, start);
    if (!chineseScript(start)) return chain;

    const known = safe.get(chain);
    if (known) return known;

    const kept = [
      ...new Set([
        start,
        ...languageCodes(start).filter((code) => codes.includes(code)),
        ...chain,
        ...(fallback && last ? [last] : [])
      ])
    ].filter((code) => !otherChineseScript(start, code));
    safe.set(chain, kept);
    return kept;
  };
}
