import {
  configuredFallbacks,
  scriptSafeFallback,
  type DuxtFallbackLocale
} from '../utils/locale-script';

/**
 * Keep the two Chinese scripts apart in the interface's own strings.
 *
 * A plugin and not `i18n.config.ts`: a site may write its own `fallbackLocale`
 * there, and only here has it been merged. The value covers every locale at
 * once, so it does not follow the active one and nothing carries over between
 * two requests — each has its own composer.
 */
export default defineNuxtPlugin({
  name: 'duxt:locale-script',
  dependsOn: ['i18n:plugin'],
  async setup(nuxtApp) {
    const i18n = nuxtApp.$i18n;
    const written = i18n.fallbackLocale.value as DuxtFallbackLocale;
    const codes = i18n.localeCodes.value as string[];
    const last = codes.includes('en-GB') ? 'en-GB' : i18n.defaultLocale;
    const safe = scriptSafeFallback(written, codes, last);
    if (safe === written) return;

    i18n.fallbackLocale.value = safe as typeof i18n.fallbackLocale.value;

    // i18n loads the fallbacks it was configured with. A locale that lost all
    // of them to the script rule falls back to `last`, which it does not know.
    const load = async (locale: string) => {
      const needed = configuredFallbacks(locale, safe).includes(last);
      const known = configuredFallbacks(undefined, written).includes(last);
      if (needed && !known) await i18n.loadLocaleMessages(last as never);
    };
    await load(i18n.locale.value);
    nuxtApp.hook('i18n:beforeLocaleSwitch', ({ newLocale }) => load(newLocale));
  }
});
