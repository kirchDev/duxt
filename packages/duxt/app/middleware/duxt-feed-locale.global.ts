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

  let locale = prefix;
  if (prefix) {
    to.meta.duxtFeedLocale = prefix;
  } else if (
    import.meta.server
      ? useRequestEvent()?.context.duxtStaticExport
      : nuxt.isHydrating
  ) {
    // The unprefixed permalink serves the default language. Keep the export's
    // locale when i18n detects a different browser preference on startup.
    locale = useState('duxt:static-feed-locale', () =>
      import.meta.server
        ? i18n.localeCodes.value.find((code) => code === i18n.defaultLocale)
        : undefined
    ).value;
  }

  if (locale && i18n.locale.value !== locale) {
    await i18n.loadLocaleMessages(locale);
    i18n.locale.value = locale;
  }
});
