import {
  fallbackWithLocaleChain,
  registerLocaleFallbacker,
  type LocaleFallbacker
} from '@intlify/core-base';
import {
  scriptSafeFallbacker,
  type DuxtLocaleFallbacker
} from '../utils/locale-script';

/**
 * Keep the two Chinese scripts apart in the interface's own strings.
 *
 * BEFORE i18n's plugin: vue-i18n reads the registered fallbacker once, when it
 * creates a composer. What is registered depends on the build alone and takes
 * the reader's locale as an argument, so two requests sharing it share nothing
 * of each other. `fallbackLocale` keeps the value the site wrote.
 */
export default defineNuxtPlugin({
  name: 'duxt:locale-script-chain',
  enforce: 'pre',
  setup() {
    const { locales, defaultLocale } = useRuntimeConfig().public.i18n as {
      locales?: Parameters<typeof localeCodesOf>[0];
      defaultLocale?: string;
    };
    const codes = localeCodesOf(locales);

    registerLocaleFallbacker(
      scriptSafeFallbacker(
        fallbackWithLocaleChain as DuxtLocaleFallbacker,
        codes,
        duxtLastLocale(codes, defaultLocale)
      ) as LocaleFallbacker
    );
  }
});
