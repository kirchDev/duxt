import type {
  GalleryConfig,
  GalleryKind,
  GalleryLabel
} from '../types/gallery.ts';

/** The strings in `i18n/locales/<language>/duxt/gallery.json`. */
const KEYS = [
  'title',
  'hero',
  'singularHero',
  'fewHero',
  'search',
  'sort',
  'ascending',
  'descending',
  'official',
  'community',
  'filters',
  'multi',
  'clear',
  'empty',
  'noEntries',
  'submit',
  'ask',
  'bandHint',
  'bandAction',
  'none',
  'guide',
  'add'
] as const;

export type GalleryMessages = Record<(typeof KEYS)[number], string> & {
  /** Has no text of its own: a site writes one, or the line is not drawn. */
  intro: string;
  /** What the two sort orders are called: by date added, by name. */
  sortFields: string[];
};

/** The two functions of a vue-i18n composer the gallery needs. */
export interface GalleryTranslator {
  t(key: string): string;
  te(key: string, locale?: string): boolean;
}

/** The language a reader reads, with Chinese split into its two scripts. */
function language(code: string): string {
  const base = code.split('-')[0]!;
  if (base !== 'zh') return base;

  try {
    return new Intl.Locale(code).maximize().script ?? base;
  } catch {
    return base;
  }
}

/** The entry of a per-locale record written in the reader's language. */
function sibling<T>(
  record: Record<string, T> | undefined,
  locale: string
): T | undefined {
  return Object.entries(record ?? {}).find(
    ([code]) => code !== locale && language(code) === language(locale)
  )?.[1];
}

/**
 * A site's strings, whose `hero` also replaces the shipped `fewHero`: the
 * heading would otherwise change its subject between four entries and five.
 */
function own(messages: Partial<GalleryMessages> | undefined) {
  return messages?.hero ? { fewHero: messages.hero, ...messages } : messages;
}

/**
 * The interface strings, with the site's `gallery.messages` over them.
 *
 * An override written for one region serves the others of its language. The
 * English ones reach another language only where the package has no strings for
 * it: the text they replace is then the English fallback.
 */
export function galleryMessages(
  { t, te }: GalleryTranslator,
  locale: string,
  overrides: GalleryConfig['messages']
): GalleryMessages {
  const shipped = Object.fromEntries(
    KEYS.map((key) => [key, t(`duxt.gallery.${key}`)])
  ) as Record<(typeof KEYS)[number], string>;

  return {
    ...shipped,
    intro: '',
    sortFields: [t('duxt.gallery.sortAdded'), t('duxt.gallery.sortName')],
    ...(te('duxt.gallery.title', locale) ? {} : own(overrides?.['en-GB'])),
    ...own(sibling(overrides, locale)),
    ...own(overrides?.[locale])
  };
}

/**
 * The words behind the number in the heading.
 *
 * Counted by the language the words are in, which is English where neither the
 * package nor the site has any for the locale. English is also named as the
 * second choice: for a code it does not know, `Intl` would take the language of
 * the machine, and the server's is not the reader's.
 */
export function galleryHero(
  translator: GalleryTranslator,
  locale: string,
  overrides: GalleryConfig['messages'],
  count: number
): string {
  const text = galleryMessages(translator, locale, overrides);
  if (count === 1) return text.singularHero;

  const translated =
    translator.te('duxt.gallery.hero', locale) ||
    sibling(overrides, locale)?.hero ||
    overrides?.[locale]?.hero;
  const form = new Intl.PluralRules([translated ? locale : 'en', 'en']).select(
    count
  );
  if (form === 'few') return text.fewHero;
  // French counts 0 like 1; the heading has always said "0 entrées".
  return form === 'one' && count > 0 ? text.singularHero : text.hero;
}

export function galleryLabel(
  label: GalleryLabel | undefined,
  locale: string,
  fallback: string
) {
  if (typeof label === 'string') return label;
  return (
    label?.[locale] ?? sibling(label, locale) ?? label?.['en-GB'] ?? fallback
  );
}

export function galleryPackageLabel(name: string, prefix?: string) {
  return prefix && name.startsWith(prefix) ? name.slice(prefix.length) : name;
}

/** The one kind of a gallery that declares none. */
export const websiteKind: GalleryKind = {
  id: 'website',
  label: { 'en-GB': 'Website' },
  icon: 'lucide:globe',
  requiresWebsite: true
};

/** A kind's label; the built-in one is an interface string. */
export function galleryKindLabel(
  { t }: GalleryTranslator,
  kind: GalleryKind | undefined,
  locale: string,
  fallback: string
) {
  return kind === websiteKind
    ? t('duxt.gallery.website')
    : galleryLabel(kind?.label, locale, fallback);
}
