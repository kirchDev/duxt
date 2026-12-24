import {
  chineseScript,
  configuredFallbacks,
  otherChineseScript,
  type DuxtFallbackLocale
} from '../utils/locale-script';

/**
 * Load the strings a Chinese reader's chain ends at.
 *
 * i18n loads the fallbacks it was configured with. Where a site names others,
 * `locale-script-chain.ts` still ends at `last`, which i18n does not know.
 */
export default defineNuxtPlugin({
  name: 'duxt:locale-script',
  dependsOn: ['i18n:plugin'],
  async setup(nuxtApp) {
    const i18n = nuxtApp.$i18n;
    const last = duxtLastLocale(
      i18n.localeCodes.value as string[],
      i18n.defaultLocale
    );
    const load = async (locale: string) => {
      const written = i18n.fallbackLocale.value as DuxtFallbackLocale;
      if (
        last &&
        written &&
        chineseScript(locale) &&
        !otherChineseScript(locale, last) &&
        !configuredFallbacks(locale, written).includes(last)
      )
        await i18n.loadLocaleMessages(last as never);
    };
    await load(i18n.locale.value);
    nuxtApp.hook('i18n:beforeLocaleSwitch', ({ newLocale }) => load(newLocale));
  }
});
