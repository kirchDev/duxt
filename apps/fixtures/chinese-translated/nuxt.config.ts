import { join } from 'node:path';

/**
 * A site written in Simplified Chinese and partly translated into English and
 * Traditional Chinese: English stands between a Traditional reader and an
 * original in the other script.
 *
 * Everything the original says about a page another language has carries the
 * word "Urtext", which is what a Traditional reader must not find.
 *
 * `apps/www/scripts/check-locales.ts` builds it as it stands, and once more
 * with the two Chinese codes exchanged.
 */
const origin = 'https://example.test';

export default defineNuxtConfig({
  extends: [join(process.env.DUXT_LOCALES_FIXTURE_REPO!, 'packages/duxt')],
  buildDir: '.nuxt',
  nitro: { prerender: { crawlLinks: false } },
  compatibilityDate: '2026-09-02',
  site: { url: origin },
  i18n: {
    baseUrl: origin,
    defaultLocale: 'zh-CN',
    detectBrowserLanguage: { fallbackLocale: 'en-GB' }
  },
  runtimeConfig: { public: { i18n: { baseUrl: origin } } }
});
