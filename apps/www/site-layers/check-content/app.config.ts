import { siteSources } from '../../app/site-sources';

export default defineAppConfig({
  duxt: {
    sources: [
      ...siteSources,
      {
        path: 'apps/www/fixtures/wiki-fixture/reference',
        slug: 'fixture-reference',
        name: 'Fixture reference',
        history: false,
        generated: [
          {
            type: 'openapi',
            path: 'apps/demo/content/v3.yaml',
            label: 'OpenAPI',
            slug: 'openapi',
            navigation: false,
            versions: [
              {
                version: 'v3.x',
                path: 'apps/demo/content/v3.yaml',
                default: true
              },
              {
                version: 'v1.x',
                path: 'apps/demo/content/v1.yaml',
                status: 'eol'
              }
            ]
          }
        ]
      },
      {
        path: 'apps/www/fixtures/wiki-fixture/docs',
        slug: 'wiki',
        pageType: 'article',
        origin: { repo: 'kirchDev/duxt', ref: 'dev' },
        history: false,
        locales: [
          'en-GB',
          { locale: 'de', path: 'apps/www/fixtures/wiki-fixture/de' }
        ]
      },
      {
        path: 'apps/www/fixtures/wiki-fixture/single',
        slug: 'single-page-wiki',
        pageType: 'article',
        history: false,
        locales: ['en-GB']
      },
      {
        path: 'apps/www/fixtures/build-extension/page-types',
        slug: 'page-types',
        pageType: 'fixture-article',
        history: false,
        locales: ['en-GB']
      },
      {
        path: 'apps/www/fixtures/build-extension/docs',
        slug: 'extension-fixture',
        history: false,
        flavor: 'fixture-flavor',
        locales: ['en-GB'],
        generated: [
          {
            type: 'fixture-section',
            path: 'apps/www/fixtures/build-extension/fixture.txt',
            label: 'Fixture section',
            // Built for the checks, which read it by URL; nothing for a
            // reader of the dev server to find in the menu.
            navigation: false
          },
          {
            type: 'inherited-section',
            path: 'apps/www/fixtures/build-extension/fixture.txt',
            label: 'Inherited layer section',
            navigation: false
          },
          // Two releases whose names fold alike (#184): both stay reachable.
          {
            type: 'changelog',
            path: 'apps/www/fixtures/build-extension/CHANGELOG.md',
            label: 'Release URLs',
            slug: 'release-urls',
            navigation: false
          },
          {
            type: 'changelog',
            path: 'apps/www/fixtures/build-extension/bumpthis-releases.md',
            label: 'Shared releases',
            slug: 'shared-releases',
            navigation: false,
            options: { dateFormat: '%B %d, %Y' }
          }
        ]
      },
      // Editions. The redirect check (#203): `/install` goes to the main
      // edition, `/health` and `/status` stay the server routes'. The
      // switcher (#194): PHP unversioned, Go and Rust each on a version axis
      // of their own; `only-php` exists in one edition, `guide/models` is
      // `orm/models` in Go and falls back to Rust's `guide`.
      {
        path: 'apps/www/fixtures/editions/php',
        slug: 'php',
        history: false,
        locales: ['en-GB']
      },
      {
        path: 'apps/www/fixtures/editions/go/v2',
        slug: 'go',
        version: 'v2',
        default: true,
        history: false,
        locales: ['en-GB']
      },
      {
        path: 'apps/www/fixtures/editions/go/v1',
        slug: 'go',
        version: 'v1',
        status: 'deprecated',
        history: false,
        locales: ['en-GB']
      },
      // An older Go version in French alone (#215): its prefix claims no
      // English path, so Go v2's own `v0/models` is served at `/go/v0/models`
      // and is the exact counterpart of PHP's `v0/models`.
      {
        path: 'apps/www/fixtures/editions/go/v0',
        slug: 'go',
        version: 'v0',
        status: 'eol',
        history: false,
        locales: ['fr']
      },
      {
        path: 'apps/www/fixtures/editions/rust/1.x',
        slug: 'rust',
        version: '1.x',
        default: true,
        history: false,
        locales: ['en-GB']
      },
      {
        path: 'apps/www/fixtures/editions/rust/0.x',
        slug: 'rust',
        version: '0.x',
        status: 'eol',
        history: false,
        locales: ['en-GB']
      }
    ],
    editions: {
      label: 'Language',
      items: [
        { source: 'php', label: 'PHP', icon: 'vscode-icons:file-type-php' },
        { source: 'go', label: 'Go', icon: 'vscode-icons:file-type-go' },
        {
          source: 'rust',
          label: 'Rust',
          icon: 'vscode-icons:file-type-rust'
        }
      ]
    }
  }
});
