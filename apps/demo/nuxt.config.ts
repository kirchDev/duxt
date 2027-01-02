import { fileURLToPath } from 'node:url';
import { defineNuxtConfig } from 'nuxt/config';
import { publishFontLicenses } from '../../packages/duxt/build/config/theme';
import { version } from '../../packages/duxt/package.json';
import { refuseGitDirectory } from '../../scripts/git-dir-guard';
import { claimNuxtProcess } from '../www/scripts/nuxt-process-guard';

const siteDir = fileURLToPath(new URL('.', import.meta.url));
const command = process.argv.slice(2).join(' ') || 'Nuxt';
refuseGitDirectory(siteDir, command);
claimNuxtProcess(siteDir, command);

const origin = 'https://demo.duxt.page';
const cloudflare = (process.env.NITRO_PRESET ?? '').startsWith('cloudflare');

// PostHog behind the consent banner, in duxt.app's project, wherever the key is
// set: the deploy passes it, and a local run may (see apps/www/nuxt.config.ts).
const posthogKey = process.env.DUXT_POSTHOG_KEY || undefined;

export default defineNuxtConfig({
  ...(process.env.DUXT_OFFLINE === '1'
    ? {
        buildDir: '.nuxt',
        experimental: { chromeDevtoolsProjectSettings: false }
      }
    : {}),
  extends: [
    '@kirchdev/duxt',
    '@kirchdev/duxt-api-reference',
    '@kirchdev/duxt-gallery',
    '@kirchdev/duxt-tfplugindocs',
    '@kirchdev/duxt-wiki',
    ...(posthogKey ? ['@kirchdev/duxt-posthog', '@kirchdev/duxt-consent'] : [])
  ],
  appConfig: {
    duxt: {
      version: `v${version}`,
      ...(posthogKey
        ? {
            posthog: {
              key: posthogKey,
              region: 'eu',
              mode: 'consent'
            }
          }
        : {})
    },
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
      ]
    }
  },
  ...(!cloudflare
    ? {
        plugins: [
          fileURLToPath(new URL('./fixtures/aside-links.ts', import.meta.url)),
          fileURLToPath(
            new URL('./fixtures/outline-switch.ts', import.meta.url)
          ),
          fileURLToPath(
            new URL('../fixtures/container-width.ts', import.meta.url)
          )
        ]
      }
    : {}),
  css: ['~/assets/css/demo.css'],
  app: {
    head: {
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }]
    }
  },
  // The theme preview imports its text and code fonts directly.
  modules: [
    (_, nuxt) =>
      publishFontLicenses(nuxt, [
        'inter',
        'geist',
        'geist-mono',
        'jetbrains-mono'
      ])
  ],
  compatibilityDate: '2026-09-02',
  i18n: { baseUrl: origin },
  runtimeConfig: {
    public: {
      i18n: { baseUrl: origin },
      createEditorOrigin: 'https://duxt.app'
    }
  },
  ...(cloudflare
    ? {
        content: { database: { type: 'd1', bindingName: 'DB' } },
        ogImage: { zeroRuntime: true, security: { renderTimeout: 60_000 } },
        routeRules: {
          '/**': { prerender: true },
          '/echo': { prerender: false },
          '/echo/**': { prerender: false },
          '/v2.x/changelog/feed.json': { prerender: false }
        },
        nitro: {
          prerender: {
            crawlLinks: true,
            routes: [
              '/',
              '/sitemap.xml',
              '/docs',
              '/openapi',
              '/bruno',
              '/wiki',
              '/changelog',
              '/terraform',
              '/showcase',
              '/de-DE/showcase'
            ],
            ignore: [/\/_payload\.json\?_b=/],
            failOnError: false,
            concurrency: 8
          }
        }
      }
    : {})
});
