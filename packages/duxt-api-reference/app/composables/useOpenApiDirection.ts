import { inject } from 'vue';
import type { ComputedRef } from 'vue';

interface ContentLanguage {
  dir: 'ltr' | 'rtl';
  lang?: string;
}

/**
 * Which way a page of the reference and its description run.
 *
 * `content` is what the core page binds on its own title and body: `dir` and
 * `lang` of a page that runs against the interface, or nothing. `layout` turns
 * a block drawn by this layer inside such a body back to the interface.
 *
 * Injected by its key rather than imported, so the layer still runs beside a
 * core that is older than it. Both are empty there.
 */
export function useOpenApiDirection() {
  const { locale } = useI18n();
  const provided = inject<ComputedRef<ContentLanguage | undefined> | null>(
    'duxt:content-language',
    null
  );

  return {
    content: computed<Partial<ContentLanguage>>(() => provided?.value ?? {}),
    layout: computed<Partial<ContentLanguage>>(() =>
      provided?.value
        ? {
            dir: provided.value.dir === 'ltr' ? 'rtl' : 'ltr',
            lang: locale.value
          }
        : {}
    )
  };
}
