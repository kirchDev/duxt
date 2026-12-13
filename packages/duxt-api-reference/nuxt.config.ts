import { fileURLToPath } from 'node:url';

const layer = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * `@kirchdev/duxt-api-reference`: OpenAPI documents and Bruno collections as
 * pages, with the try-it client they share. Extend it after the core:
 * `extends: ['@kirchdev/duxt', '@kirchdev/duxt-api-reference']`.
 *
 * The section types and the `reference` page type come from `duxt.build.ts`;
 * this file wires the runtime half. Every path goes through `layer()` because a
 * layer's relative path is read from the consumer's directory — except
 * `langDir`, which @nuxtjs/i18n resolves per layer itself.
 */
const files = (lang: string) => [
  `${lang}/duxt/openapi.json`,
  `${lang}/duxt/bruno.json`
];

export default defineNuxtConfig({
  components: [
    {
      path: layer('./app/components/content'),
      global: true,
      pathPrefix: false
    },
    {
      path: layer('./app/components'),
      ignore: ['content/**'],
      pathPrefix: false
    }
  ],
  modules: [layer('./module.ts')],
  css: [layer('./app/assets/css/api-reference.css')],
  i18n: {
    langDir: 'locales',
    locales: [
      { code: 'en-GB', files: files('en') },
      { code: 'en-US', files: files('en') },
      { code: 'de-DE', files: files('de') },
      { code: 'es-ES', files: files('es') },
      { code: 'fr-FR', files: files('fr') },
      { code: 'pt-PT', files: files('pt') },
      { code: 'pt-BR', files: files('pt') }
    ]
  }
});
