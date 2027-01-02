import { defineNuxtConfig } from 'nuxt/config';

export default defineNuxtConfig({
  extends: ['@kirchdev/duxt'],
  i18n: { baseUrl: 'https://docs.example.org' },
  runtimeConfig: { public: { i18n: { baseUrl: 'https://docs.example.org' } } },
  routeRules: { '/**': { prerender: true } },
  nitro: { prerender: { crawlLinks: true, failOnError: true } },
  compatibilityDate: '2026-09-02',
  vite: process.env.DUXT_TUNNEL
    ? { server: { hmr: { protocol: 'wss', clientPort: 443 } } }
    : undefined
});
