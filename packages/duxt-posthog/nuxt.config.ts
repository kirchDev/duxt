import { fileURLToPath } from 'node:url';

export default defineNuxtConfig({
  modules: ['@nuxt/scripts'],
  alias: { '@duxt-posthog': fileURLToPath(new URL('./app', import.meta.url)) }
});
