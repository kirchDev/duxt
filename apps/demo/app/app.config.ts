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
    announcements: [
      {
        // Use a new identity so a dismissal of the old notice cannot hide this one.
        id: 'demo-notice',
        placement: 'above-header',
        variant: 'brand',
        text: {
          'en-GB': 'This is the duxt demo with fictional content.',
          'en-US': 'This is the duxt demo with fictional content.',
          'de-DE': 'Das ist die duxt-Demo mit erfundenen Inhalten.',
          'es-ES': 'Esta es la demo de duxt con contenido ficticio.',
          'fr-FR': 'C’est la démo de duxt, avec du contenu fictif.',
          'pt-PT': 'Esta é a demonstração do duxt, com conteúdo fictício.',
          'pt-BR': 'Esta é a demo do duxt, com conteúdo fictício.'
        },
        link: {
          to: 'https://duxt.app',
          label: {
            'en-GB': 'Visit duxt.app',
            'en-US': 'Visit duxt.app',
            'de-DE': 'duxt.app besuchen',
            'es-ES': 'Visitar duxt.app',
            'fr-FR': 'Visiter duxt.app',
            'pt-PT': 'Visitar duxt.app',
            'pt-BR': 'Visite duxt.app'
          }
        }
      }
    ],
    landing: {
      description: {
        'en-GB':
          'See how duxt turns Markdown, API definitions and other documentation sources into a working site.',
        'de-DE':
          'Erlebe, wie duxt aus Markdown, API-Definitionen und anderen Dokumentationsquellen eine funktionierende Website macht.',
        'es-ES':
          'Descubre cómo duxt convierte Markdown, definiciones de API y otras fuentes de documentación en un sitio web funcional.',
        'fr-FR':
          'Découvrez comment duxt crée un site fonctionnel à partir de Markdown, de définitions d’API et d’autres sources de documentation.',
        'pt-PT':
          'Veja como o duxt transforma Markdown, definições de API e outras fontes de documentação num site funcional.'
      },
      featuresTitle: {
        'en-GB': 'Explore the demo',
        'de-DE': 'Demo erkunden',
        'es-ES': 'Explora la demo',
        'fr-FR': 'Explorer la démo',
        'pt-PT': 'Explorar a demonstração'
      },
      features: [
        {
          title: {
            'en-GB': 'Docs',
            'de-DE': 'Dokumentation',
            'es-ES': 'Documentación',
            'fr-FR': 'Documentation',
            'pt-PT': 'Documentação'
          },
          description: {
            'en-GB':
              'Browse versioned Markdown guides with diagrams, code examples and images.',
            'de-DE':
              'Lies Markdown-Anleitungen in verschiedenen Versionen mit Diagrammen, Codebeispielen und Bildern.',
            'es-ES':
              'Consulta guías Markdown en distintas versiones, con diagramas, ejemplos de código e imágenes.',
            'fr-FR':
              'Parcourez des guides Markdown en plusieurs versions, avec des diagrammes, des exemples de code et des images.',
            'pt-PT':
              'Consulte guias Markdown em várias versões, com diagramas, exemplos de código e imagens.'
          },
          to: '/docs',
          icon: 'lucide:book-open-text'
        },
        {
          title: 'OpenAPI',
          description: {
            'en-GB':
              'Explore the reference for a fictional freight API, generated from an OpenAPI specification.',
            'de-DE':
              'Entdecke die aus einer OpenAPI-Spezifikation erzeugte Referenz für eine fiktive Fracht-API.',
            'es-ES':
              'Explora la referencia de una API ficticia de transporte de mercancías, generada a partir de una especificación OpenAPI.',
            'fr-FR':
              'Explorez la référence d’une API de fret fictive, générée à partir d’une spécification OpenAPI.',
            'pt-PT':
              'Explore a referência de uma API fictícia de transporte de mercadorias, gerada a partir de uma especificação OpenAPI.'
          },
          to: '/openapi',
          icon: 'vscode-icons:file-type-swagger'
        },
        {
          title: 'Bruno',
          description: {
            'en-GB':
              'Browse the freight API’s Bruno collection, with a page for each request.',
            'de-DE':
              'Stöbere in der Bruno-Sammlung zur Fracht-API mit einer eigenen Seite für jede Anfrage.',
            'es-ES':
              'Consulta la colección Bruno de la API de transporte, con una página para cada petición.',
            'fr-FR':
              'Parcourez la collection Bruno de l’API de fret, avec une page pour chaque requête.',
            'pt-PT':
              'Consulte a coleção Bruno da API de transporte, com uma página para cada pedido.'
          },
          to: '/bruno',
          icon: 'vscode-icons:file-type-bruno'
        },
        {
          title: 'Wiki',
          description: {
            'en-GB':
              'Follow links between articles in a field guide to the fictional Lumen archipelago.',
            'de-DE':
              'Folge den Links zwischen Artikeln in einem Inselführer zum fiktiven Lumen-Archipel.',
            'es-ES':
              'Sigue los enlaces entre los artículos de una guía de campo del archipiélago ficticio de Lumen.',
            'fr-FR':
              'Suivez les liens entre les articles d’un guide de terrain sur l’archipel fictif de Lumen.',
            'pt-PT':
              'Siga as ligações entre artigos de um guia de campo sobre o arquipélago fictício de Lumen.'
          },
          to: '/wiki',
          icon: 'lucide:book-open'
        },
        {
          title: {
            'en-GB': 'Changelog',
            'de-DE': 'Änderungsprotokoll',
            'es-ES': 'Registro de cambios',
            'fr-FR': 'Journal des modifications',
            'pt-PT': 'Registo de alterações'
          },
          description: {
            'en-GB':
              'Read release notes by version, generated from a Markdown changelog.',
            'de-DE':
              'Lies Versionshinweise, die aus einem Markdown-Änderungsprotokoll erzeugt werden.',
            'es-ES':
              'Lee las notas de cada versión, generadas a partir de un registro de cambios en Markdown.',
            'fr-FR':
              'Lisez les notes de chaque version, générées à partir d’un journal des modifications en Markdown.',
            'pt-PT':
              'Leia as notas de cada versão, geradas a partir de um registo de alterações em Markdown.'
          },
          to: '/changelog',
          icon: 'lucide:tag'
        },
        {
          title: 'Terraform/OpenTofu',
          description: {
            'en-GB':
              'Look up resources for the Linear provider in a reference generated with tfplugindocs.',
            'de-DE':
              'Schlage Ressourcen des Linear-Providers in einer mit tfplugindocs erzeugten Referenz nach.',
            'es-ES':
              'Consulta los recursos del proveedor de Linear en una referencia generada con tfplugindocs.',
            'fr-FR':
              'Consultez les ressources du fournisseur Linear dans une référence générée avec tfplugindocs.',
            'pt-PT':
              'Consulte os recursos do fornecedor Linear numa referência gerada com tfplugindocs.'
          },
          to: '/terraform',
          icon: 'vscode-icons:file-type-terraform'
        },
        {
          title: {
            'en-GB': 'Showcase',
            'de-DE': 'Showcase',
            'es-ES': 'Galería',
            'fr-FR': 'Galerie',
            'pt-PT': 'Galeria'
          },
          description: {
            'en-GB':
              'Browse a gallery of sites, tools and projects, with a page for each entry.',
            'de-DE':
              'Entdecke Websites, Werkzeuge und Projekte in einer Galerie mit eigener Seite für jeden Eintrag.',
            'es-ES':
              'Recorre una galería de sitios web, herramientas y proyectos, con una página para cada entrada.',
            'fr-FR':
              'Parcourez une galerie de sites, d’outils et de projets, avec une page pour chaque entrée.',
            'pt-PT':
              'Explore uma galeria de sites, ferramentas e projetos, com uma página para cada entrada.'
          },
          to: '/showcase',
          icon: 'lucide:layout-grid'
        }
      ]
    },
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
