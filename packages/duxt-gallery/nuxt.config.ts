import { fileURLToPath } from 'node:url';

const layer = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// Seven locales, like the core: naming another one here would switch it on for
// every site. The core adds the opt-in ones from `i18n/locales` on request.
const files = (lang: string) => [`${lang}/duxt/gallery.json`];

export default defineNuxtConfig({
  css: [layer('./app/assets/css/gallery.css')],
  components: [{ path: layer('./app/components'), pathPrefix: false }],
  modules: [layer('./module.ts')],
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
