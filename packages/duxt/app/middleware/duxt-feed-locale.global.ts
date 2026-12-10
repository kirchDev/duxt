import { splitLocalePath } from '../utils/locale-path';

/** Use the language in a feed permalink even when i18n leaves URLs unprefixed. */
export default defineNuxtRouteMiddleware(async (to) => {
  const nuxt = useNuxtApp();
  const i18n = nuxt.$i18n;
  if (i18n.strategy !== 'no_prefix') return;

  const section = useAppConfig().duxt?.feed?.path;
  if (!section) return;

  const { locale: prefix, path } = splitLocalePath(
    to.path,
    i18n.localeCodes.value
  );
  if (prefix === i18n.defaultLocale || !path.startsWith(section)) return;

  const isStaticFeedPermalink = import.meta.server
    ? useRequestEvent()?.context.duxtIsStaticFeedPermalink
    : undefined;
  let locale = prefix;
  if (isStaticFeedPermalink || (import.meta.client && nuxt.isHydrating)) {
    const linked = useState<boolean>('duxt:static-feed-permalink');
    if (isStaticFeedPermalink) linked.value = await isStaticFeedPermalink();
    if (linked.value === false) return;

    if (linked.value) {
      locale ??= i18n.localeCodes.value.find(
        (code) => code === i18n.defaultLocale
      );
    }
  }

  if (prefix) to.meta.duxtFeedLocale = prefix;
  if (locale && i18n.locale.value !== locale) {
    await i18n.loadLocaleMessages(locale);
    i18n.locale.value = locale;
  }
});
