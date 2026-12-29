import type { DuxtFallbackLocale } from '../../app/utils/locale-script';
import { sourcesForRoute } from '../sources/sources-resolve';

type LocaleSource = Parameters<typeof sourcesForRoute>[2][number];

/**
 * The languages of the translations that no served locale reads.
 *
 * The page lookup is asked instead of the codes being compared: a `de/` folder
 * serves `de-DE`, and `zh-Hant/` serves `zh-TW`.
 */
export function strandedLocales(
  resolved: readonly LocaleSource[],
  served: readonly string[],
  fallbackLocale: DuxtFallbackLocale | undefined
): string[] {
  const isRead = (source: LocaleSource) =>
    served.some((locale) =>
      sourcesForRoute(
        source.prefix || '/',
        locale,
        resolved,
        fallbackLocale
      ).includes(source)
    );

  return [
    ...new Set(
      resolved.flatMap((source) =>
        source.locale && !isRead(source) ? [source.locale] : []
      )
    )
  ];
}
