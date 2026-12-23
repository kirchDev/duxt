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

/**
 * vue-i18n's `fallbackLocale`, with the two Chinese scripts kept apart.
 *
 * vue-i18n shortens a code on its own: a string missing from `zh-TW` is looked
 * up in `zh` before the configured fallback, and `zh` is Simplified. It does not
 * do that for a locale that has an entry of its own, so every Chinese locale
 * gets one. A site without a Chinese locale keeps its value untouched.
 *
 * `last` serves a locale whose every configured fallback was the other script.
 */
export function scriptSafeFallback(
  fallback: DuxtFallbackLocale | undefined,
  codes: readonly string[],
  last: string
): DuxtFallbackLocale | undefined {
  if (!codes.some(chineseScript)) return fallback;

  const plain = typeof fallback === 'string' || Array.isArray(fallback);
  const written = plain
    ? {}
    : ((fallback || {}) as Record<string, readonly string[]>);
  const rest = plain
    ? [fallback as string | readonly string[]].flat()
    : (written.default ?? []);
  // vue-i18n appends `default` to every chain, so a Chinese entry in it would
  // reach the readers of the other script. It moves into the entries instead.
  const shared = rest.some((code) => chineseScript(code)) ? [] : rest;

  // A locale with an entry must not be named with `!`: vue-i18n then fails to
  // recognise it in the chain it already walked, and never stops.
  const plainCode = (code: string) => code.replace(/!$/, '');
  const target = (code: string) => {
    const name = plainCode(code);
    return chineseScript(name) && !codes.includes(name) ? `${name}!` : name;
  };

  const entries = codes.flatMap((code): [string, string[]][] => {
    const own = written[code] ?? [
      ...languageCodes(code).filter(
        (other) => other !== code && codes.includes(other)
      ),
      ...rest
    ];

    if (!chineseScript(code)) {
      return shared.length || !rest.length ? [] : [[code, own.map(target)]];
    }

    const allowed = own.filter(
      (other) => !otherChineseScript(code, plainCode(other))
    );
    const lost = allowed.length < own.length;
    const covered = allowed.some((other) => !chineseScript(plainCode(other)));

    return [
      [
        code,
        [
          ...new Set([
            ...allowed.map(target),
            ...(lost && !covered && !shared.length ? [last] : [])
          ])
        ]
      ]
    ];
  });

  return {
    ...written,
    ...Object.fromEntries(entries),
    default: [...shared]
  };
}
