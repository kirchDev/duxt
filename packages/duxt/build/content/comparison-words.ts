import { sameLanguage } from '../../app/utils/locale-script';
import ar from '../../i18n/locales/ar/duxt/comparison.json' with { type: 'json' };
import cs from '../../i18n/locales/cs/duxt/comparison.json' with { type: 'json' };
import da from '../../i18n/locales/da/duxt/comparison.json' with { type: 'json' };
import de from '../../i18n/locales/de/duxt/comparison.json' with { type: 'json' };
import el from '../../i18n/locales/el/duxt/comparison.json' with { type: 'json' };
import en from '../../i18n/locales/en/duxt/comparison.json' with { type: 'json' };
import es from '../../i18n/locales/es/duxt/comparison.json' with { type: 'json' };
import fi from '../../i18n/locales/fi/duxt/comparison.json' with { type: 'json' };
import fr from '../../i18n/locales/fr/duxt/comparison.json' with { type: 'json' };
import he from '../../i18n/locales/he/duxt/comparison.json' with { type: 'json' };
import hi from '../../i18n/locales/hi/duxt/comparison.json' with { type: 'json' };
import hu from '../../i18n/locales/hu/duxt/comparison.json' with { type: 'json' };
import id from '../../i18n/locales/id/duxt/comparison.json' with { type: 'json' };
import it from '../../i18n/locales/it/duxt/comparison.json' with { type: 'json' };
import ja from '../../i18n/locales/ja/duxt/comparison.json' with { type: 'json' };
import ko from '../../i18n/locales/ko/duxt/comparison.json' with { type: 'json' };
import nb from '../../i18n/locales/nb/duxt/comparison.json' with { type: 'json' };
import nl from '../../i18n/locales/nl/duxt/comparison.json' with { type: 'json' };
import pl from '../../i18n/locales/pl/duxt/comparison.json' with { type: 'json' };
import pt from '../../i18n/locales/pt/duxt/comparison.json' with { type: 'json' };
import ro from '../../i18n/locales/ro/duxt/comparison.json' with { type: 'json' };
import ru from '../../i18n/locales/ru/duxt/comparison.json' with { type: 'json' };
import sv from '../../i18n/locales/sv/duxt/comparison.json' with { type: 'json' };
import th from '../../i18n/locales/th/duxt/comparison.json' with { type: 'json' };
import tr from '../../i18n/locales/tr/duxt/comparison.json' with { type: 'json' };
import uk from '../../i18n/locales/uk/duxt/comparison.json' with { type: 'json' };
import vi from '../../i18n/locales/vi/duxt/comparison.json' with { type: 'json' };
import zhCN from '../../i18n/locales/zh-CN/duxt/comparison.json' with { type: 'json' };
import zhTW from '../../i18n/locales/zh-TW/duxt/comparison.json' with { type: 'json' };

/** Every whole language, by the name of its message folder. */
export const comparisonMessages: Record<string, typeof en> = {
  ar,
  cs,
  da,
  de,
  el,
  en,
  es,
  fi,
  fr,
  he,
  hi,
  hu,
  id,
  it,
  ja,
  ko,
  nb,
  nl,
  pl,
  pt,
  ro,
  ru,
  sv,
  th,
  tr,
  uk,
  vi,
  'zh-CN': zhCN,
  'zh-TW': zhTW
};

export type ComparisonWords = Record<
  'yes' | 'no' | 'partly' | 'unknown',
  string
>;

/**
 * Localized comparison answers for the Markdown export and search records.
 * Languages without a layer translation fall back to English.
 */
export function comparisonWords(locale = 'en'): ComparisonWords {
  const folder =
    locale in comparisonMessages
      ? locale
      : Object.keys(comparisonMessages).find((name) =>
          sameLanguage(name, locale)
        );
  const { yes, no, partly, unknown } = (
    comparisonMessages[folder ?? 'en'] ?? en
  ).duxt.page.comparison;
  return { yes, no, partly, unknown };
}
