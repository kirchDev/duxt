import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * A site that switches on languages the demo and the website do not serve.
 *
 * `apps/www/scripts/check-locales.ts` copies it next to the demo's content,
 * builds it and reads it in a browser: right-to-left pages of every companion
 * layer, social cards and the default search in scripts without spaces.
 */
const repo = process.env.DUXT_LOCALES_FIXTURE_REPO!;
const origin = 'https://example.test';

export default defineNuxtConfig({
  extends: [
    'duxt',
    'duxt-api-reference',
    'duxt-consent',
    'duxt-gallery',
    'duxt-posthog',
    'duxt-tfplugindocs',
    'duxt-wiki'
  ].map((name) => join(repo, 'packages', name)),
  // Read at build time, so it cannot live in `app.config.ts`.
  appConfig: {
    gallery: {
      kinds: [
        {
          id: 'site',
          label: 'Site',
          icon: 'lucide:globe',
          requiresWebsite: true
        },
        { id: 'tool', label: 'Tool', icon: 'lucide:wrench' },
        { id: 'project', label: 'Project', icon: 'lucide:folder' }
      ],
      submission: { url: 'https://example.test/submit' }
    }
  },
  // A module that brings languages of its own: Esperanto and a Russian for
  // Kazakhstan, which the site lists, Lithuanian, which it does not, and Greek
  // and Ukrainian, which duxt ships.
  modules: [
    (_, nuxt) => {
      nuxt.hook('i18n:registerModule', (register) =>
        register({
          langDir: fileURLToPath(new URL('module-locales', import.meta.url)),
          locales: [
            { code: 'eo', language: 'eo', name: 'Esperanto', file: 'eo.json' },
            {
              code: 'lt-LT',
              language: 'lt-LT',
              name: 'Lietuvių',
              file: 'lt.json'
            },
            { code: 'el-GR', name: 'Ελληνικά (module)', file: 'el.json' },
            {
              code: 'ru-KZ',
              language: 'ru-KZ',
              name: 'Русский (Казахстан)',
              file: 'kz.json'
            },
            { code: 'uk-UA', file: 'uk.json' }
          ]
        })
      );
    }
  ],
  // Its `node_modules` is a link to the website's, and Nuxt would otherwise
  // write the build into that directory's cache.
  buildDir: '.nuxt',
  // One language's cards at build time: the prerenderer reaches fonts by another
  // way than the server, which draws the other languages' on request.
  nitro: {
    prerender: {
      crawlLinks: false,
      routes: ['/ar/docs/card-one', '/ar/docs/card-two']
    }
  },
  compatibilityDate: '2026-09-02',
  site: { url: origin },
  i18n: { baseUrl: origin },
  runtimeConfig: { public: { i18n: { baseUrl: origin } } }
});
