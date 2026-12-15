const DEMO_NAME = {
  'en-GB': 'Demo documentation',
  de: 'Demo-Dokumentation',
  es: 'Documentación de demostración',
  fr: 'Documentation de démonstration',
  pt: 'Documentação de demonstração'
};

const OFFLINE = process.env.DUXT_OFFLINE === '1';

export const demoSources = [
  {
    path: 'apps/demo/content/wiki',
    slug: 'wiki',
    name: { 'en-GB': 'Lumen field guide', de: 'Lumen-Inselführer' },
    pageType: 'article',
    history: false,
    origin: { repo: 'kirchDev/duxt', ref: 'main' },
    locales: ['en-GB', { locale: 'de', path: 'apps/demo/content/wiki-de' }]
  },
  {
    path: 'apps/demo/content/docs',
    slug: 'docs',
    name: DEMO_NAME,
    version: 'main',
    status: 'upcoming',
    origin: { repo: 'kirchDev/duxt', ref: 'main' }
  },
  {
    path: 'apps/demo/content/docs',
    slug: 'docs',
    name: DEMO_NAME,
    version: 'v3.x',
    default: true,
    origin: { repo: 'kirchDev/duxt', ref: 'main' }
  },
  {
    path: 'apps/demo/content/docs',
    slug: 'docs',
    name: DEMO_NAME,
    version: 'v2.x',
    status: 'deprecated',
    origin: { repo: 'kirchDev/duxt', ref: 'main' }
  },
  {
    path: 'apps/demo/content/docs',
    slug: 'docs',
    name: DEMO_NAME,
    version: 'v1.x',
    status: 'eol',
    origin: { repo: 'kirchDev/duxt', ref: 'main' }
  },
  {
    ...(OFFLINE
      ? { path: 'apps/demo/fixtures/offline-terraform/docs', history: false }
      : {
          repo: 'kirchDev/terraform-provider-linear',
          path: 'docs',
          refs: [{ tag: 'v0.2.6', default: true }]
        }),
    slug: 'terraform',
    name: 'Terraform Provider',
    flavor: 'tfplugindocs'
  },
  {
    path: 'apps/demo/content/docs',
    name: DEMO_NAME,
    content: false,
    origin: { repo: 'kirchDev/duxt', ref: 'main' },
    generated: [
      {
        type: 'openapi',
        path: 'apps/demo/content/v3.yaml',
        label: 'OpenAPI',
        slug: 'openapi',
        icon: 'vscode-icons:file-type-swagger',
        versions: [
          {
            version: 'main',
            path: 'apps/demo/content/main.yaml',
            status: 'upcoming'
          },
          { version: 'v3.x', path: 'apps/demo/content/v3.yaml', default: true },
          {
            version: 'v2.x',
            path: 'apps/demo/content/v2.yaml',
            status: 'deprecated'
          },
          { version: 'v1.x', path: 'apps/demo/content/v1.yaml', status: 'eol' }
        ]
      },
      {
        type: 'bruno',
        path: 'apps/demo/content/collection',
        label: 'Bruno',
        slug: 'bruno',
        icon: 'vscode-icons:file-type-bruno',
        options: {
          tryIt: { baseUrl: '/' },
          fetch: 'https://github.com/kirchDev/duxt.git'
        }
      },
      {
        type: 'changelog',
        path: 'apps/demo/content/CHANGELOG.md',
        label: 'Changelog',
        slug: 'changelog',
        navigation: 'sections'
      },
      {
        type: 'changelog',
        path: 'apps/demo/content/CHANGELOG.md',
        label: 'Changelog (flat)',
        slug: 'changelog-flat',
        navigation: false,
        options: { granularity: 'flat' }
      }
    ]
  }
] satisfies DuxtSourceInput[];
