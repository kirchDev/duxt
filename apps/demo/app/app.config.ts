import { demoSources } from './site-sources';

const menuText = (
  en: string,
  de: string,
  es: string,
  fr: string,
  pt: string
) => ({
  'en-GB': en,
  'de-DE': de,
  'es-ES': es,
  'fr-FR': fr,
  'pt-PT': pt
});

export default defineAppConfig({
  duxt: {
    title: 'duxt demo',
    math: true,
    mermaid: { build: true },
    sources: demoSources,
    sourceOptions: {
      defaultLocale: 'en-GB',
      defaultRef: 'v3.x',
      showRepo: false
    },
    navigation: [
      { label: 'Docs', to: '/docs', icon: 'lucide:book-open-text' },
      {
        label: 'OpenAPI',
        to: '/openapi',
        icon: 'vscode-icons:file-type-swagger'
      },
      {
        label: 'Bruno',
        to: '/bruno',
        icon: 'vscode-icons:file-type-bruno'
      },
      { label: 'Wiki', to: '/wiki', icon: 'lucide:book-open' },
      { label: 'Changelog', to: '/changelog', icon: 'lucide:tag' },
      {
        label: 'Terraform/OpenTofu',
        to: '/terraform',
        icon: 'vscode-icons:file-type-terraform'
      },
      { label: 'Showcase', to: '/showcase', icon: 'lucide:layout-grid' },
      {
        label: 'Menu',
        icon: 'lucide:list-tree',
        children: [
          {
            label: menuText(
              'Images',
              'Bilder',
              'Imágenes',
              'Images',
              'Imagens'
            ),
            to: '/docs/images'
          },
          {
            label: menuText(
              'Diagrams',
              'Diagramme',
              'Diagramas',
              'Diagrammes',
              'Diagramas'
            ),
            to: '/docs/diagrams'
          },
          {
            label: {
              'en-GB': 'Nested menu',
              'de-DE': 'Verschachteltes Menü',
              'es-ES': 'Menú anidado',
              'fr-FR': 'Menu imbriqué',
              'pt-PT': 'Menu aninhado'
            },
            icon: 'lucide:list-tree',
            children: [
              {
                label: 'API',
                icon: 'lucide:webhook',
                children: [
                  {
                    label: 'OpenAPI',
                    to: '/openapi',
                    icon: 'vscode-icons:file-type-swagger'
                  },
                  {
                    label: 'Bruno',
                    to: '/bruno',
                    icon: 'vscode-icons:file-type-bruno'
                  },
                  {
                    label: {
                      'en-GB': 'Examples',
                      'de-DE': 'Beispiele',
                      'es-ES': 'Ejemplos',
                      'fr-FR': 'Exemples',
                      'pt-PT': 'Exemplos'
                    },
                    icon: 'lucide:flask-round',
                    children: [
                      {
                        label: 'Echo consignment',
                        to: '/openapi/demo/echoconsignment',
                        icon: 'lucide:send'
                      }
                    ]
                  }
                ]
              },
              { label: 'Wiki', to: '/wiki', icon: 'lucide:book-open' },
              { label: 'Changelog', to: '/changelog', icon: 'lucide:tag' }
            ]
          },
          // Four layouts from one set of options: `columns`, `span`, `width`,
          // `divided`, and each entry's `display`.
          {
            label: menuText(
              'Mega columns',
              'Mega-Spalten',
              'Mega columnas',
              'Méga colonnes',
              'Mega colunas'
            ),
            menu: 'mega',
            columns: 4,
            children: [
              {
                label: menuText(
                  'Highlights',
                  'Highlights',
                  'Destacados',
                  'À la une',
                  'Destaques'
                ),
                hideLabel: true,
                children: [
                  {
                    label: 'OpenAPI',
                    to: '/openapi',
                    image: '/assets/pipeline.svg',
                    display: 'feature',
                    description: menuText(
                      'A reference built from a spec',
                      'Eine Referenz aus einer Spec',
                      'Una referencia creada desde una spec',
                      'Une référence issue d’une spec',
                      'Uma referência criada a partir de uma spec'
                    )
                  },
                  {
                    label: 'Wiki',
                    to: '/wiki',
                    image: '/favicon.svg',
                    display: 'feature',
                    description: menuText(
                      'Pages that link each other',
                      'Seiten, die sich verlinken',
                      'Páginas enlazadas entre sí',
                      'Des pages reliées entre elles',
                      'Páginas ligadas entre si'
                    )
                  }
                ]
              },
              {
                label: 'API',
                divided: true,
                children: [
                  { label: 'OpenAPI', to: '/openapi' },
                  { label: 'Bruno', to: '/bruno' },
                  {
                    label: 'Echo consignment',
                    to: '/openapi/demo/echoconsignment'
                  },
                  {
                    label: menuText(
                      'All of the API',
                      'Die ganze API',
                      'Toda la API',
                      'Toute l’API',
                      'Toda a API'
                    ),
                    to: '/openapi',
                    display: 'more'
                  }
                ]
              },
              {
                label: menuText(
                  'Content',
                  'Inhalte',
                  'Contenido',
                  'Contenu',
                  'Conteúdo'
                ),
                children: [
                  { label: 'Wiki', to: '/wiki' },
                  { label: 'Changelog', to: '/changelog' },
                  { label: 'Terraform/OpenTofu', to: '/terraform' }
                ]
              },
              {
                label: menuText(
                  'Writing',
                  'Schreiben',
                  'Escritura',
                  'Rédaction',
                  'Escrita'
                ),
                children: [
                  {
                    label: menuText(
                      'Images',
                      'Bilder',
                      'Imágenes',
                      'Images',
                      'Imagens'
                    ),
                    to: '/docs/images'
                  },
                  {
                    label: menuText(
                      'Diagrams',
                      'Diagramme',
                      'Diagramas',
                      'Diagrammes',
                      'Diagramas'
                    ),
                    to: '/docs/diagrams'
                  },
                  {
                    label: menuText(
                      'Versions',
                      'Versionen',
                      'Versiones',
                      'Versions',
                      'Versões'
                    ),
                    to: '/docs/versions'
                  }
                ]
              }
            ]
          },
          {
            label: menuText(
              'Mega grid',
              'Mega-Raster',
              'Mega rejilla',
              'Méga grille',
              'Mega grelha'
            ),
            menu: 'mega',
            columns: 3,
            children: [
              {
                label: 'OpenAPI',
                to: '/openapi',
                icon: 'lucide:webhook',
                display: 'feature',
                description: menuText(
                  'A reference built from a spec',
                  'Eine Referenz aus einer Spec',
                  'Una referencia creada desde una spec',
                  'Une référence issue d’une spec',
                  'Uma referência criada a partir de uma spec'
                )
              },
              {
                label: 'Bruno',
                to: '/bruno',
                icon: 'lucide:send',
                display: 'feature',
                description: menuText(
                  'The same API as a collection',
                  'Dieselbe API als Collection',
                  'La misma API como colección',
                  'La même API en collection',
                  'A mesma API como coleção'
                )
              },
              {
                label: 'Wiki',
                to: '/wiki',
                icon: 'lucide:book-open',
                display: 'feature',
                badge: menuText('New', 'Neu', 'Nuevo', 'Nouveau', 'Novo'),
                description: menuText(
                  'Pages that link each other',
                  'Seiten, die sich verlinken',
                  'Páginas enlazadas entre sí',
                  'Des pages reliées entre elles',
                  'Páginas ligadas entre si'
                )
              },
              {
                label: 'Terraform/OpenTofu',
                to: '/terraform',
                icon: 'lucide:boxes',
                display: 'feature',
                description: menuText(
                  'A provider’s reference',
                  'Referenz eines Providers',
                  'La referencia de un proveedor',
                  'La référence d’un fournisseur',
                  'A referência de um fornecedor'
                )
              },
              {
                label: menuText(
                  'Try a request',
                  'Anfrage ausprobieren',
                  'Probar una petición',
                  'Essayer une requête',
                  'Experimentar um pedido'
                ),
                to: '/openapi/demo/echoconsignment',
                component: 'DemoNavPromo',
                description: menuText(
                  'A site’s own component',
                  'Eine eigene Komponente der Seite',
                  'Un componente propio del sitio',
                  'Un composant propre au site',
                  'Um componente próprio do site'
                )
              },
              {
                label: menuText(
                  'See every release',
                  'Alle Releases ansehen',
                  'Ver todas las versiones',
                  'Voir toutes les versions',
                  'Ver todas as versões'
                ),
                to: '/changelog',
                display: 'callout'
              }
            ]
          },
          {
            label: menuText(
              'Mega panel',
              'Mega-Panel',
              'Mega panel',
              'Méga panneau',
              'Mega painel'
            ),
            menu: 'mega',
            width: 'full',
            columns: 6,
            divided: true,
            children: [
              {
                label: menuText(
                  'Demo area',
                  'Demobereich',
                  'Área de demo',
                  'Espace démo',
                  'Área de demonstração'
                ),
                span: 2,
                image: '/assets/pipeline.svg',
                description: menuText(
                  'One invented API, drawn from every source format duxt reads.',
                  'Eine erfundene API, gezeichnet aus jedem Quellformat, das duxt liest.',
                  'Una API inventada, dibujada desde cada formato que duxt lee.',
                  'Une API inventée, rendue depuis chaque format lu par duxt.',
                  'Uma API inventada, desenhada a partir de cada formato que o duxt lê.'
                ),
                children: [
                  {
                    label: menuText(
                      'Start with the source',
                      'Mit der Quelle anfangen',
                      'Empezar por la fuente',
                      'Commencer par la source',
                      'Começar pela fonte'
                    ),
                    to: '/docs/source',
                    display: 'more'
                  }
                ]
              },
              {
                label: 'API',
                children: [
                  {
                    label: 'OpenAPI',
                    to: '/openapi',
                    icon: 'vscode-icons:file-type-swagger'
                  },
                  {
                    label: 'Bruno',
                    to: '/bruno',
                    icon: 'vscode-icons:file-type-bruno'
                  }
                ]
              },
              {
                label: menuText(
                  'Content',
                  'Inhalte',
                  'Contenido',
                  'Contenu',
                  'Conteúdo'
                ),
                children: [
                  {
                    label: 'Wiki',
                    to: '/wiki',
                    icon: 'lucide:book-open',
                    badge: menuText('New', 'Neu', 'Nuevo', 'Nouveau', 'Novo')
                  },
                  { label: 'Changelog', to: '/changelog', icon: 'lucide:tag' }
                ]
              },
              {
                label: menuText(
                  'Writing',
                  'Schreiben',
                  'Escritura',
                  'Rédaction',
                  'Escrita'
                ),
                children: [
                  {
                    label: menuText(
                      'Images',
                      'Bilder',
                      'Imágenes',
                      'Images',
                      'Imagens'
                    ),
                    to: '/docs/images',
                    icon: 'lucide:image'
                  },
                  {
                    label: menuText(
                      'Diagrams',
                      'Diagramme',
                      'Diagramas',
                      'Diagrammes',
                      'Diagramas'
                    ),
                    to: '/docs/diagrams',
                    icon: 'lucide:workflow'
                  }
                ]
              },
              {
                label: 'Infra',
                children: [
                  {
                    label: 'Terraform/OpenTofu',
                    to: '/terraform',
                    icon: 'vscode-icons:file-type-terraform'
                  },
                  {
                    label: menuText(
                      'Versions',
                      'Versionen',
                      'Versiones',
                      'Versions',
                      'Versões'
                    ),
                    to: '/docs/versions',
                    icon: 'lucide:git-branch'
                  }
                ]
              }
            ]
          },
          {
            label: menuText(
              'Mega images',
              'Mega-Bilder',
              'Mega imágenes',
              'Méga images',
              'Mega imagens'
            ),
            menu: 'mega',
            width: 'full',
            columns: 4,
            children: [
              {
                label: 'API',
                image: '/assets/pipeline.svg',
                children: [
                  { label: 'OpenAPI', to: '/openapi' },
                  { label: 'Bruno', to: '/bruno' }
                ]
              },
              {
                label: menuText(
                  'Content',
                  'Inhalte',
                  'Contenido',
                  'Contenu',
                  'Conteúdo'
                ),
                image: '/assets/screenshot.png',
                children: [
                  { label: 'Wiki', to: '/wiki' },
                  { label: 'Changelog', to: '/changelog' }
                ]
              },
              {
                label: menuText(
                  'Writing',
                  'Schreiben',
                  'Escritura',
                  'Rédaction',
                  'Escrita'
                ),
                image: '/assets/ornament.png',
                children: [
                  {
                    label: menuText(
                      'Images',
                      'Bilder',
                      'Imágenes',
                      'Images',
                      'Imagens'
                    ),
                    to: '/docs/images'
                  },
                  {
                    label: menuText(
                      'Diagrams',
                      'Diagramme',
                      'Diagramas',
                      'Diagrammes',
                      'Diagramas'
                    ),
                    to: '/docs/diagrams'
                  }
                ]
              },
              {
                label: 'Infra',
                image: '/assets/screenshot-dark.png',
                children: [
                  { label: 'Terraform/OpenTofu', to: '/terraform' },
                  {
                    label: menuText(
                      'Versions',
                      'Versionen',
                      'Versiones',
                      'Versions',
                      'Versões'
                    ),
                    to: '/docs/versions'
                  }
                ]
              }
            ]
          }
        ]
      }
    ],
    sections: [{ label: 'Docs', to: '/docs', icon: 'lucide:book-open-text' }],
    legal: {
      imprint: 'https://kirch.dev/impressum',
      privacyPolicy: 'https://kirch.dev/datenschutz'
    }
  }
});
