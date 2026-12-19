import { join } from 'node:path';

const repo = process.env.DUXT_SPLIT_FIXTURE_REPO!;

export default defineNuxtConfig({
  extends: [join(repo, 'packages/duxt')],
  modules: [join(repo, 'apps/www/modules/unreleased-pages.ts')],
  compatibilityDate: '2026-09-02',
  site: { url: 'https://example.test' },
  i18n: { baseUrl: 'https://example.test' },
  content: { database: { type: 'd1', bindingName: 'DB' } },
  ogImage: { enabled: false },
  routeRules: { '/**': { prerender: true } },
  nitro: {
    compatibilityDate: '2026-09-02',
    prerender: { crawlLinks: true, failOnError: false }
  }
});
