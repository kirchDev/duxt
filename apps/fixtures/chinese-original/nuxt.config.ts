import { join } from 'node:path';

/**
 * A site written in Simplified Chinese and served to readers of both scripts,
 * without a translation: its original is all a Traditional reader can get.
 *
 * `apps/www/scripts/check-locales.ts` builds it as it stands, and once more
 * with the two codes exchanged in its configuration.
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
    detectBrowserLanguage: { fallbackLocale: 'zh-CN' }
  },
  runtimeConfig: { public: { i18n: { baseUrl: origin } } }
});
