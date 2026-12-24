import { inject } from 'vue';
import type { ComputedRef } from 'vue';
import type { DuxtDirection } from '@duxt/utils/direction';

/** What the page on screen is written in, where that is not the interface. */
export interface DuxtContentLanguage {
  dir: DuxtDirection;
  /** Unknown for a source that declares no language. */
  lang?: string;
}

/**
 * Provided by `DuxtContentPage.vue`. A string rather than a symbol, so a
 * companion layer can inject it without importing it from a core that may be
 * older than the key.
 */
export const DUXT_CONTENT_LANGUAGE = 'duxt:content-language';

/**
 * The locale of the source the page on screen came from. Provided beside the
 * key above, and also where the page reads in the interface's direction.
 */
export const DUXT_CONTENT_LOCALE = 'duxt:content-locale';

/**
 * `dir` and `lang` for the text of a page that runs against the interface.
 *
 * Bound with `v-bind` on the title, the description and the body. Empty for a
 * page in the reader's direction, which is every page of a left-to-right site.
 */
export function useDuxtContentLanguage(): ComputedRef<
  Partial<DuxtContentLanguage>
> {
  const language = inject<ComputedRef<DuxtContentLanguage | undefined> | null>(
    DUXT_CONTENT_LANGUAGE,
    null
  );

  return computed(() => language?.value ?? {});
}

/**
 * The interface's own `dir` and `lang`, for a block drawn INSIDE such a text.
 *
 * Empty on every other page: the element inherits the right ones there.
 */
export function useDuxtInterfaceLanguage(): ComputedRef<
  Partial<DuxtContentLanguage>
> {
  const language = useDuxtContentLanguage();
  const layout = useDuxtDirection();
  const { locale } = useI18n();

  return computed(() =>
    language.value.dir ? { dir: layout.value, lang: locale.value } : {}
  );
}
