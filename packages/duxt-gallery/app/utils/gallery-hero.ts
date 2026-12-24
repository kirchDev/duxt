import { fallbackWithLocaleChain } from '@intlify/core-base';
import type { GalleryConfig } from '../types/gallery.ts';
import {
  galleryMessages,
  galleryOverrides,
  type GalleryTranslator
} from './gallery-messages.ts';

/** What the heading asks of a vue-i18n composer beside its strings. */
export interface GalleryCounter extends GalleryTranslator {
  t(key: string): string;
  t(key: string, named: object, options: { locale: string }): string;
  readonly fallbackLocale: { readonly value: unknown };
  readonly availableLocales: readonly string[];
}

/** vue-i18n types the codes as the ones of the site it is compiled in. */
const messageChain = fallbackWithLocaleChain as unknown as (
  context: object,
  fallback: unknown,
  start: string
) => string[];

/** In the order of `duxt.gallery.heroForms`. */
const FORMS = ['hero', 'singularHero', 'fewHero'] as const;
type Form = (typeof FORMS)[number];

interface Source {
  /** The locale whose rules its words are counted by. */
  locale: string;
  forms: Partial<Record<Form, string>>;
}

/**
 * The catalogue `t('duxt.gallery.hero')` is read from.
 *
 * vue-i18n does not say which one that was, so its chain is walked for the
 * first with the same words. The locales after the chain are for the last one
 * the core adds for a Chinese reader.
 *
 * A site's own file is merged into the shipped one before it gets here.
 * `heroForms` repeats the shipped words, which tells the two apart: only forms
 * by the author of `hero` are kept.
 */
function catalogue(i18n: GalleryCounter, reader: string): Source {
  const { t, te, availableLocales } = i18n;
  const hero = t('duxt.gallery.hero');
  const at = (key: string, locale: string) =>
    te(key, locale) ? t(key, {}, { locale }) : undefined;

  const locale = [
    ...messageChain({}, i18n.fallbackLocale.value, reader),
    ...availableLocales
  ].find((code) => at('duxt.gallery.hero', code) === hero);
  if (!locale) return { locale: 'en', forms: {} };

  const shipped = at('duxt.gallery.heroForms', locale)?.split(' / ') ?? [];
  const forms: Source['forms'] = {};
  for (const [index, form] of FORMS.entries()) {
    const word = at(`duxt.gallery.${form}`, locale);
    if ((word === shipped[index]) === (hero === shipped[0])) forms[form] = word;
  }
  return { locale, forms };
}

/**
 * The form a number takes in a locale.
 *
 * English is the second choice: for a code it does not know, `Intl` would take
 * the language of the machine, and the server's is not the reader's. It is also
 * the answer for a code that is no language tag, which `Intl` refuses.
 */
function plural(locale: string, count: number): Intl.LDMLPluralRule {
  try {
    return new Intl.PluralRules([locale, 'en']).select(count);
  } catch {
    return new Intl.PluralRules('en').select(count);
  }
}

/**
 * The words behind the number in the heading.
 *
 * Counted by the language `hero` is written in, wherever that comes from. A
 * second form beside it has to come from the same place: anything else belongs
 * to another language or another subject, and `hero` stands for it.
 */
export function galleryHero(
  i18n: GalleryCounter,
  reader: string,
  overrides: GalleryConfig['messages'],
  count: number
): string {
  const text = galleryMessages(i18n, reader, overrides);
  if (count === 1) return text.singularHero;

  const { own, sibling, english } = galleryOverrides(i18n, reader, overrides);
  const { locale, forms }: Source =
    [
      { locale: reader, forms: own },
      { locale: reader, forms: sibling },
      { locale: 'en-GB', forms: english }
    ].find((source): source is Source => source.forms?.hero !== undefined) ??
    catalogue(i18n, reader);

  const rule = plural(locale, count);
  // French counts 0 like 1; the heading has always said "0 entrées".
  const form: Form =
    rule === 'few'
      ? 'fewHero'
      : rule === 'one' && count > 0
        ? 'singularHero'
        : 'hero';

  return forms[form] === text[form] ? text[form] : text.hero;
}
