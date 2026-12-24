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

/** A site's strings a reader of `locale` is shown, the strongest first. */
export function galleryOverrides(
  { te }: GalleryTranslator,
  locale: string,
  overrides: GalleryConfig['messages']
) {
  return {
    own: overrides?.[locale],
    sibling: sibling(overrides, locale),
    english: te('duxt.gallery.title', locale) ? undefined : overrides?.['en-GB']
  };
}

/**
 * The interface strings, with the site's `gallery.messages` over them.
 *
 * An override written for one region serves the others of its language. The
 * English ones reach another language only where the package has no strings for
 * it: the text they replace is then the English fallback.
 */
export function galleryMessages(
  translator: GalleryTranslator,
  locale: string,
  overrides: GalleryConfig['messages']
): GalleryMessages {
  const { t } = translator;
  const { own, sibling, english } = galleryOverrides(
    translator,
    locale,
    overrides
  );
  const shipped = Object.fromEntries(
    KEYS.map((key) => [key, t(`duxt.gallery.${key}`)])
  ) as Record<(typeof KEYS)[number], string>;

  return {
    ...shipped,
    intro: '',
    sortFields: [t('duxt.gallery.sortAdded'), t('duxt.gallery.sortName')],
    ...english,
    ...sibling,
    ...own
  };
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
