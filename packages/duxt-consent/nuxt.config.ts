import { fileURLToPath } from 'node:url';

const layer = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const files = (lang: string) => [`${lang}/duxt/consent.json`];

export default defineNuxtConfig({
  modules: [layer('./module.ts')],
  // Also how a service layer's build sees that something can ask the reader.
  alias: { '@duxt-consent': layer('./app') },
  i18n: {
    langDir: 'locales',
    locales: [
      { code: 'en-GB', files: files('en') },
      { code: 'en-US', files: files('en') },
      { code: 'de-DE', files: files('de') },
      { code: 'es-ES', files: files('es') },
      { code: 'fr-FR', files: files('fr') },
      { code: 'pt-PT', files: files('pt') },
      { code: 'pt-BR', files: [...files('pt'), ...files('pt-BR')] }
    ]
  }
});
