import { fileURLToPath } from 'node:url';
import { defineNuxtConfig } from 'nuxt/config';
import { version } from '../../packages/duxt/package.json';
import { refuseGitDirectory } from '../../scripts/git-dir-guard';
import { claimNuxtProcess } from '../www/scripts/nuxt-process-guard';

const siteDir = fileURLToPath(new URL('.', import.meta.url));
const command = process.argv.slice(2).join(' ') || 'Nuxt';
refuseGitDirectory(siteDir, command);
claimNuxtProcess(siteDir, command);

const origin = 'https://demo.duxt.page';
const cloudflare = (process.env.NITRO_PRESET ?? '').startsWith('cloudflare');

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
    '@kirchdev/duxt-wiki'
  ],
  appConfig: {
    duxt: { version: `v${version}` },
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
        plugins: ['aside-links', 'container-width'].map((name) =>
          fileURLToPath(
            new URL(
              `../www/fixtures/build-extension/app/plugins/${name}.ts`,
              import.meta.url
            )
          )
        )
      }
    : {}),
  compatibilityDate: '2026-09-02',
  i18n: { baseUrl: origin },
  runtimeConfig: { public: { i18n: { baseUrl: origin } } },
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
