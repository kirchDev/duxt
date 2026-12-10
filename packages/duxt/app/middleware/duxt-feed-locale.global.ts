import { splitLocalePath } from '../utils/locale-path';

/** Use the language in a feed permalink even when i18n leaves URLs unprefixed. */
export default defineNuxtRouteMiddleware(async (to) => {
  const i18n = useNuxtApp().$i18n;
  if (i18n.strategy !== 'no_prefix') return;

  const section = useAppConfig().duxt?.feed?.path;
  if (!section) return;

  const { locale, path } = splitLocalePath(to.path, i18n.localeCodes.value);
  if (!locale || locale === i18n.defaultLocale || !path.startsWith(section))
    return;

  to.meta.duxtFeedLocale = locale;
  if (i18n.locale.value !== locale) {
    await i18n.loadLocaleMessages(locale);
    i18n.locale.value = locale;
  }
});
