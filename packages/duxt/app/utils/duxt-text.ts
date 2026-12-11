/**
 * A configured string that may also be a translation.
 *
 * Three shapes, because they serve three different consumers and none of them
 * is served well by the other two:
 *
 *  - a LITERAL — `'Guide'` — for the single-language site, which is most of
 *    them, and which must not have to learn i18n to name a navbar entry;
 *  - a KEY — `'nav.guide'` — for the site that already has locale files and
 *    wants the theme's own interface text to live in them;
 *  - a RECORD — `{ 'en-GB': 'Guide', 'de-DE': 'Anleitung' }` — for the site
 *    with two languages and eight labels, where creating and registering a
 *    locale file per language costs more than it saves.
 *
 * A literal and a key are the same TYPE, and the difference between them is
 * decided by whether the key is registered, never by a heuristic on the text.
 */

/** How a string is looked up. Returns undefined when nothing is registered. */
export type DuxtTextLookup = (key: string) => string | undefined;

/**
 * Config keys whose values are prose.
 *
 * An allowlist rather than a walk over every string: `to`, `icon`, `variant`,
 * `prefix` and `collection` are also strings, and running a URL through a
 * translation lookup is how a link silently becomes something else.
 */
const TEXT_KEYS = new Set([
  'badge',
  'copyright',
  'description',
  'group',
  'headline',
  // A heading whose list is a sibling rather than a child, so it cannot be
  // spelled `title` and be resolved by the entry above. A prose key added
  // WITHOUT a line here does not fail — it renders its own locale record as
  // JSON on the page, which is exactly how this one was found.
  'highlightsTitle',
  'label',
  // A NAME, never an address. A source's display name and
  // `duxt.organization.name` are both prose a site may translate; the strings
  // beside them a reader might mistake for names — `collection`, `prefix`,
  // `repo`, `slug` — are absent from this list and stay untouched, which is
  // the whole reason it is an allowlist rather than a walk.
  'name',
  // An announcement's sentence. Neither `label` nor `description`, because it
  // is the whole of what the banner says rather than a caption on something
  // else — and it needs the line here for the same reason the entry above does.
  'text',
  'title'
]);

/**
 * A locale code, as a record's keys are written: `en`, `en-GB`, `zh-Hant-TW`.
 *
 * Needed because a text key may now hold something that is NOT a text: a badge
 * is `{ label, icon, variant, to }`, and a record of locales is
 * `{ 'en-GB': …, 'de-DE': … }`. Both are objects of strings, so the values
 * cannot tell them apart — the KEYS can, and a config field whose keys are all
 * locale codes is a locale record. `to` alone would match, which is why every
 * key has to: `label` never will.
 */
const LOCALE_CODE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

/** Whether a value is a text to resolve, rather than a tree to walk into. */
function isTextValue(value: unknown): boolean {
  if (typeof value === 'string') return true;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;

  const entries = Object.entries(value);
  return (
    entries.length > 0 &&
    entries.every(
      ([key, entry]) => typeof entry === 'string' && LOCALE_CODE.test(key)
    )
  );
}

/** One value: key if one is registered, own language, base language, or as written. */
export function resolveDuxtText(
  value: unknown,
  locale: string,
  lookup: DuxtTextLookup
): unknown {
  if (typeof value === 'string') return lookup(value) ?? value;

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, string>;
    if (Object.values(record).some((entry) => typeof entry !== 'string')) {
      return value;
    }

    // `pt-BR` falls back to any `pt-*` the record does carry, mirroring what
    // the locale FILES already do — a record written for `pt-PT` should not
    // leave a Brazilian reader with English.
    const base = locale.split('-')[0];
    const sameLanguage = Object.entries(record).find(
      ([code]) => code.split('-')[0] === base
    );

    return record[locale] ?? sameLanguage?.[1] ?? Object.values(record)[0];
  }

  return value;
}

/** The texts of a written terminal session. `command` and `prompt` are not. */
const TERMINAL_TEXT_KEYS = new Set([
  'answer',
  'confirm',
  'frames',
  'message',
  'multiselect',
  'output',
  'select'
]);

/**
 * The steps of `terminal`, whose texts sit under keys that mean something else
 * elsewhere and partly in lists. `pick` names an option as any of its languages
 * spells it, so a translated list does not need a translated choice.
 */
function resolveTerminalSteps(
  steps: unknown[],
  locale: string,
  lookup: DuxtTextLookup
): unknown[] {
  const text = (value: unknown) => resolveDuxtText(value, locale, lookup);
  const each = (value: unknown) =>
    Array.isArray(value) ? value.map(text) : text(value);

  return steps.map((step) => {
    if (!step || typeof step !== 'object') return step;
    const raw = step as Record<string, unknown>;
    const options = raw.select ?? raw.multiselect;
    const pick = (value: unknown) => {
      const option = (Array.isArray(options) ? options : []).find(
        (candidate) =>
          candidate &&
          typeof candidate === 'object' &&
          Object.values(candidate).includes(value)
      );
      return text(option ?? value);
    };

    return Object.fromEntries(
      Object.entries(raw).map(([key, value]) => [
        key,
        key === 'pick'
          ? Array.isArray(value)
            ? value.map(pick)
            : pick(value)
          : TERMINAL_TEXT_KEYS.has(key)
            ? each(value)
            : value
      ])
    );
  });
}

/**
 * The same, over a whole config tree: only the keys above are touched.
 *
 * `memo` remembers every object and list already resolved, by identity, so a
 * subtree met again — the same object under a new parent — is answered rather
 * than walked. It holds for one locale and one lookup only: the caller keeps
 * one per locale and drops it whenever the catalogue or the tree changes, and
 * the tree must not be mutated in between.
 */
export function resolveDuxtTexts<T>(
  node: T,
  locale: string,
  lookup: DuxtTextLookup,
  memo?: WeakMap<object, unknown>
): T {
  if (!node || typeof node !== 'object') return node;

  const known = memo?.get(node);
  if (known !== undefined) return known as T;

  let result: unknown;
  if (Array.isArray(node)) {
    result = node.map((entry) => resolveDuxtTexts(entry, locale, lookup, memo));
  } else {
    const fields: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node)) {
      if (key === 'terminal' && Array.isArray(value)) {
        fields[key] = resolveTerminalSteps(value, locale, lookup);
        continue;
      }

      // A text key may carry a structure instead — `badge` takes either a text
      // or a whole badge — so the value decides, not the key alone.
      fields[key] =
        TEXT_KEYS.has(key) && isTextValue(value)
          ? resolveDuxtText(value, locale, lookup)
          : resolveDuxtTexts(value, locale, lookup, memo);
    }
    result = fields;
  }

  memo?.set(node, result);
  return result as T;
}

/**
 * A text field where a plain string is required — an aria-label, a title
 * attribute, a list key.
 *
 * The config type keeps `DuxtText` because that is what a consumer may WRITE;
 * by the time a component reads the value, `useDuxtConfig` has resolved it.
 * This states that narrowing without asserting it: an unresolved record yields
 * undefined rather than `[object Object]` in the DOM.
 */
export const asText = (value: DuxtText | undefined): string | undefined =>
  typeof value === 'string' ? value : undefined;
