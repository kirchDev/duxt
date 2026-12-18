import {
  docsOrigin,
  docsOriginHint,
  remoteDocsLink
} from '../utils/deployment-links';

export function useDuxtDocsLink() {
  const localLink = useDuxtLink();
  const localePath = useLocalePath();
  const { locales } = useI18n();
  const landingOnly = useDuxtConfig().deployment === 'landing';
  const configured = useRuntimeConfig().public.duxtDocsOrigin;
  let origin: string | undefined;
  if (landingOnly) {
    try {
      origin = docsOrigin(configured);
    } catch {
      throw createError({
        statusCode: 500,
        statusMessage: docsOriginHint,
        fatal: true
      });
    }
  }

  return (to = '/') =>
    origin
      ? remoteDocsLink(
          origin,
          to,
          localePath('/').replace(/\/$/, ''),
          localeCodesOf(locales.value)
        )
      : localLink(to);
}

export function useDuxtActionLink() {
  const landingOnly = useDuxtConfig().deployment === 'landing';
  const localLink = useDuxtLink();
  const docsLink = useDuxtDocsLink();

  return (action: { to?: string; docs?: boolean }, fallbackTo?: string) =>
    landingOnly && action.docs
      ? docsLink(action.to)
      : localLink(action.to ?? fallbackTo ?? '/');
}
