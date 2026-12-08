import de from '../../i18n/locales/de/duxt/page.json' with { type: 'json' };
import en from '../../i18n/locales/en/duxt/page.json' with { type: 'json' };
import es from '../../i18n/locales/es/duxt/page.json' with { type: 'json' };
import fr from '../../i18n/locales/fr/duxt/page.json' with { type: 'json' };
import pt from '../../i18n/locales/pt/duxt/page.json' with { type: 'json' };

const messages: Record<string, typeof en> = { de, en, es, fr, pt };

export type ComparisonWords = Record<'yes' | 'no' | 'partly', string>;

/**
 * The words `:yes`, `:no` and `:partly` stand for, where no i18n runs: the
 * Markdown export and the search records. The layer's own, English for a
 * language it does not ship.
 */
export function comparisonWords(locale?: string): ComparisonWords {
  const { yes, no, partly } = (messages[locale?.split('-')[0] ?? 'en'] ?? en)
    .duxt.page.comparison;
  return { yes, no, partly };
}
