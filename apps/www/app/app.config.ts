import { showcaseLabels } from '../showcase/messages.ts';

// Theme and navigation belong to the consuming site. Source declarations live
// in the content layer selected by nuxt.config.ts, so Content's build loader
// and Nuxt's runtime app config see the same public or check-only sources.

// The site uses the same five locale records for menus and landing copy.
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

const getStarted = {
  label: {
    'en-GB': 'Get started',
    'de-DE': 'Erste Schritte',
    'es-ES': 'Primeros pasos',
    'fr-FR': 'Bien démarrer',
    'pt-PT': 'Começar'
  },
  to: '/getting-started/installation',
  icon: 'lucide:arrow-right'
};

export default defineAppConfig({
  duxt: {
    math: true,
    /**
     * The site's own name. The layer ships no `title` of its own: a name is the
     * one thing a documentation theme cannot guess, and "duxt" in every
     * downstream header was exactly that mistake.
     *
     * A plain literal, not a record: the word is the same in every language —
     * the rule that also keeps `'GitHub'` and `'shadcn-vue'` below unwrapped.
     */
    title: 'duxt',

    /**
     * This site's own wordmark, set exactly the way a consumer sets theirs.
     *
     * The layer ships no `logo` at all, so `DuxtBrand` falls back to a generic
     * icon beside `title` for anyone who does not set one. Serving duxt's mark
     * from the layer would put it in every downstream header, which is the one
     * thing a documentation theme must not do.
     */
    logo: {
      src: '/wordmark.svg',
      srcDark: '/wordmark-dark.svg',
      alt: 'duxt'
    },

    /** The social card uses the dark accent from docs/_assets/brand/brand.json. */
    ogImage: { accent: '#7d7bf5' },

    /**
     * The release is canonical; the work in `main` and the retained minor
     * release lines remain reachable as editions. Tags are resolved from the
     * remote during every build, so release-please never needs to update this
     * list when it cuts the next version.
     */
    // `latest` is the docs source's default (and therefore has no URL prefix);
    // the concrete tag behind it moves automatically whenever a newer release
    // exists. `v3.x` stays the default for the independently versioned demo.
    // Its `slug` keeps it below `/demo` while `showRepo` keeps the remote docs
    // source at the root.
    sourceOptions: {
      defaultLocale: 'en-GB',
      defaultRef: 'v3.x',
      showRepo: false
    },
    // The feed, pointed at a section that has dated entries. Off by default in
    // the layer; this site turns it on so the route is exercised.
    feed: { path: '/adr', title: 'duxt — decisions' },

    // Nobody needs the decisions to use duxt; they are read by whoever changes
    // it, so they stand with the maintainer pages. A release without that
    // section shows them on their own.
    decisionLog: { section: 'contributing' },

    // Written out in full: `mergeDuxtConfig` REPLACES an array
    // rather than merging into it, so naming `navigation` at all means naming
    // every entry. The layer ships only the generic Docs entry; the Resources
    // dropdown below is duxt's own: links that leave the site, which belong to
    // this site and not to a stranger's header.
    //
    // The Docs entry carries no `to` on purpose. `DuxtHeader.linkTarget`
    // resolves it to the first section, and `entryActive` lights it wherever
    // ANY section is — giving it an explicit `to` would narrow the highlight
    // back to one section.
    navigation: [
      { label: 'Docs', icon: 'lucide:book-open-text' },
      { label: showcaseLabels, icon: 'lucide:layout-grid', to: '/showcase' },
      {
        label: {
          'en-GB': 'Resources',
          'de-DE': 'Ressourcen',
          'es-ES': 'Recursos',
          'fr-FR': 'Ressources',
          'pt-PT': 'Recursos'
        },
        icon: 'lucide:library',
        children: [
          // What a reader of these docs reaches for next, all of it elsewhere.
          // The project's own background is in the documentation's sidebar.
          {
            label: {
              'en-GB': 'Starter template',
              'de-DE': 'Starter-Vorlage',
              'es-ES': 'Plantilla inicial',
              'fr-FR': 'Modèle de départ',
              'pt-PT': 'Modelo inicial'
            },
            to: 'https://github.com/kirchDev/duxt-starter',
            icon: 'lucide:rocket',
            description: {
              'en-GB': 'A ready-to-run documentation site',
              'de-DE': 'Eine startklare Dokumentationsseite',
              'es-ES': 'Un sitio de documentación listo para usar',
              'fr-FR': 'Un site de documentation prêt à l’emploi',
              'pt-PT': 'Um site de documentação pronto a usar'
            },
            external: true
          },
          {
            label: 'Nuxt Content',
            to: 'https://content.nuxt.com',
            icon: 'lucide:file-text',
            description: {
              'en-GB': 'Sourcing, parsing and querying',
              'de-DE': 'Beschaffen, parsen und abfragen',
              'es-ES': 'Obtención, análisis y consulta',
              'fr-FR': 'Récupération, analyse et requêtes',
              'pt-PT': 'Obtenção, análise e consulta'
            },
            external: true
          },
          {
            label: {
              'en-GB': 'Markdown syntax',
              'de-DE': 'Markdown-Syntax',
              'es-ES': 'Sintaxis de Markdown',
              'fr-FR': 'Syntaxe Markdown',
              'pt-PT': 'Sintaxe Markdown'
            },
            to: 'https://content.nuxt.com/docs/files/markdown',
            icon: 'lucide:code',
            description: {
              'en-GB': 'How components are written in Markdown',
              'de-DE': 'Wie Komponenten in Markdown geschrieben werden',
              'es-ES': 'Cómo se escriben componentes en Markdown',
              'fr-FR': 'Comment écrire des composants en Markdown',
              'pt-PT': 'Como se escrevem componentes em Markdown'
            },
            external: true
          }
        ]
      },
      // The generated changelog, PLACED BY HAND — which is the whole reason
      // `withGeneratedSections` leaves a section it already finds in the row
      // alone. The declaration below says `navigation: 'navigation'`, so the
      // entry belongs in this row rather than in the section row; appending it
      // would put it last, and after Credits is not where a release log goes.
      //
      // The label is a plain string for the reason the declaration's is: it is
      // the same word the section itself is labelled with, and the two saying
      // different things in the same language is worse than not translating a
      // word most languages have borrowed anyway.
      { label: 'Releases', to: '/releases', icon: 'lucide:tag' },
      // THE DEMO AREA, placed by hand for the same reason the releases above
      // are: appended, it would land after Credits, and the thing this site
      // exists to show is not an afterthought of it.
      //
      // Labelled for the AREA and not for the reference inside it — `Demo`
      // rather than `Demo API`, because the row underneath already names the
      // two parts, and an entry called after one of its own children reads as
      // a second link to it.
      //
      // It points at the AREA, not at one page in it: `/demo` is where the
      // second source starts, and its own section row — the prose and the
      // reference — takes over from there. The highlight is a prefix match, so
      // the entry stays lit across every version of the reference under it.
      { label: 'Demo', to: '/demo', icon: 'lucide:flask-conical' }
    ],

    sidebar: { pageIcons: false },

    // THE DOCUMENTATION SOURCE'S OWN ROW, and it is written out because the
    // layer's default row assumes the section names it ships. These are this
    // site's folders, at the root, where the source that has no slug serves
    // them — the demo API beside them is in the navbar row instead, because it
    // is a thing standing next to the documentation rather than a part of it.
    //
    // Written out per language rather than pointed at the layer's own
    // `duxt.defaults.sections.*` keys. Those keys are the layer's PRIVATE
    // namespace: they exist to translate the defaults a consumer has not
    // overridden, and renaming one is an internal change that would silently
    // leave this site rendering the key itself. A consumer's labels are the
    // consumer's, and for a handful of strings the record form costs less than
    // a locale file per language. `pt-BR` and `en-US` resolve through the
    // base-language fallback in `resolveDuxtText`, so five entries serve seven
    // locales.
    sections: [
      {
        label: {
          'en-GB': 'Get started',
          'de-DE': 'Loslegen',
          'es-ES': 'Primeros pasos',
          'fr-FR': 'Démarrer',
          'pt-PT': 'Começar'
        },
        to: '/getting-started',
        icon: 'lucide:rocket'
      },
      // THE RELEASES UP TO 0.14 have these three folders, and no edition after
      // them does. The sidebar draws only the sections an edition has, so each
      // reader sees one set. They go once those releases are no longer published.
      {
        label: {
          'en-GB': 'Concepts',
          'de-DE': 'Konzepte',
          'es-ES': 'Conceptos',
          'fr-FR': 'Concepts',
          'pt-PT': 'Conceitos'
        },
        to: '/concepts',
        icon: 'lucide:compass'
      },
      {
        label: {
          'en-GB': 'Guides',
          'de-DE': 'Anleitungen',
          'es-ES': 'Guías',
          'fr-FR': 'Guides',
          'pt-PT': 'Guias'
        },
        to: '/guides',
        icon: 'lucide:book-open'
      },
      {
        label: {
          'en-GB': 'Add-ons',
          'de-DE': 'Add-ons',
          'es-ES': 'Complementos',
          'fr-FR': 'Extensions',
          'pt-PT': 'Extensões'
        },
        to: '/add-ons',
        icon: 'lucide:puzzle'
      },
      {
        label: {
          'en-GB': 'Writing pages',
          'de-DE': 'Seiten schreiben',
          'es-ES': 'Escribir páginas',
          'fr-FR': 'Rédiger des pages',
          'pt-PT': 'Escrever páginas'
        },
        to: '/writing',
        icon: 'lucide:pen-line'
      },
      {
        label: {
          'en-GB': 'Sources and versions',
          'de-DE': 'Quellen und Versionen',
          'es-ES': 'Fuentes y versiones',
          'fr-FR': 'Sources et versions',
          'pt-PT': 'Fontes e versões'
        },
        to: '/sources',
        icon: 'lucide:git-branch'
      },
      {
        label: {
          'en-GB': 'API docs and more',
          'de-DE': 'API-Doku und mehr',
          'es-ES': 'Documentación de API y más',
          'fr-FR': 'Docs d’API et plus',
          'pt-PT': 'Documentação de API e mais'
        },
        to: '/content-types',
        icon: 'lucide:shapes'
      },
      {
        label: {
          'en-GB': 'Customise',
          'de-DE': 'Anpassen',
          'es-ES': 'Personalizar',
          'fr-FR': 'Personnaliser',
          'pt-PT': 'Personalizar'
        },
        to: '/customization',
        icon: 'lucide:palette'
      },
      {
        label: {
          'en-GB': 'Feedback and analytics',
          'de-DE': 'Feedback und Analyse',
          'es-ES': 'Comentarios y analítica',
          'fr-FR': 'Retours et analyse',
          'pt-PT': 'Feedback e análise'
        },
        to: '/analytics',
        icon: 'lucide:chart-line'
      },
      {
        label: {
          'en-GB': 'Search, SEO and AI',
          'de-DE': 'Suche, SEO und KI',
          'es-ES': 'Búsqueda, SEO e IA',
          'fr-FR': 'Recherche, SEO et IA',
          'pt-PT': 'Pesquisa, SEO e IA'
        },
        to: '/discovery',
        icon: 'lucide:search'
      },
      {
        label: {
          'en-GB': 'Build and deploy',
          'de-DE': 'Bauen und ausliefern',
          'es-ES': 'Compilar y desplegar',
          'fr-FR': 'Compiler et déployer',
          'pt-PT': 'Compilar e implementar'
        },
        to: '/operations',
        icon: 'lucide:server'
      },
      {
        label: {
          'en-GB': 'Reference',
          'de-DE': 'Referenz',
          'es-ES': 'Referencia',
          'fr-FR': 'Référence',
          'pt-PT': 'Referência'
        },
        to: '/reference',
        icon: 'lucide:list'
      },
      // The project itself comes last.
      {
        label: {
          'en-GB': 'About duxt',
          'de-DE': 'Über duxt',
          'es-ES': 'Acerca de duxt',
          'fr-FR': 'À propos de duxt',
          'pt-PT': 'Sobre o duxt'
        },
        to: '/about',
        icon: 'lucide:heart'
      },
      // The maintainer pages, the decisions included (`decisionLog`).
      {
        label: {
          'en-GB': 'Contributing',
          'de-DE': 'Mitwirken',
          'es-ES': 'Contribuir',
          'fr-FR': 'Contribuer',
          'pt-PT': 'Contribuir'
        },
        to: '/contributing',
        icon: 'lucide:hand-helping'
      },

      // THE SECOND SOURCE'S OWN PART, in the same list — the row is filtered by
      // the area the reader is in, so this one is invisible on every page of
      // the documentation above and stands beside the generated reference on
      // every page under `/demo`.
      //
      // The generated parts are written here too, and only for their ORDER:
      // appended, they would land after the Terraform entry. An entry at a
      // per-version section's own URL still follows the reader's version —
      // the layer points it at the edition being read, so `/demo/openapi`
      // below is `/demo/v2.x/openapi` to a reader on `v2.x`. The labels are
      // the tool or format each part renders, the same word in every language.
      {
        label: {
          'en-GB': 'Overview',
          'de-DE': 'Überblick',
          'es-ES': 'Resumen',
          'fr-FR': 'Vue d’ensemble',
          'pt-PT': 'Visão geral'
        },
        to: '/demo',
        icon: 'lucide:book-open-text'
      },
      {
        label: 'OpenAPI',
        to: '/demo/openapi',
        icon: 'vscode-icons:file-type-swagger'
      },
      {
        label: 'Bruno',
        to: '/demo/bruno',
        icon: 'vscode-icons:file-type-bruno'
      },
      { label: 'Wiki', to: '/demo/wiki', icon: 'lucide:book-open' },
      { label: 'Changelog', to: '/demo/changelog', icon: 'lucide:tag' },
      // A source dialect remains ordinary documentation: a second source
      // nested under `/demo`, not a generated section.
      {
        label: 'Terraform/OpenTofu',
        to: '/demo/terraform',
        icon: 'vscode-icons:file-type-terraform'
      },
      // The menus a navbar entry can open. They come last on purpose: their links
      // repeat the chips above, and of two entries claiming a page the first
      // stays lit.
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
                to: '/demo/openapi',
                icon: 'vscode-icons:file-type-swagger'
              },
              {
                label: 'Bruno',
                to: '/demo/bruno',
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
                    to: '/demo/openapi/demo/echoconsignment',
                    icon: 'lucide:send'
                  }
                ]
              }
            ]
          },
          { label: 'Wiki', to: '/demo/wiki', icon: 'lucide:book-open' },
          { label: 'Changelog', to: '/demo/changelog', icon: 'lucide:tag' }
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
                to: '/demo/openapi',
                image: '/demo/pipeline.svg',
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
                to: '/demo/wiki',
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
              { label: 'OpenAPI', to: '/demo/openapi' },
              { label: 'Bruno', to: '/demo/bruno' },
              {
                label: 'Echo consignment',
                to: '/demo/openapi/demo/echoconsignment'
              },
              {
                label: menuText(
                  'All of the API',
                  'Die ganze API',
                  'Toda la API',
                  'Toute l’API',
                  'Toda a API'
                ),
                to: '/demo/openapi',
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
              { label: 'Wiki', to: '/demo/wiki' },
              { label: 'Changelog', to: '/demo/changelog' },
              { label: 'Terraform/OpenTofu', to: '/demo/terraform' }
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
                to: '/demo/images'
              },
              {
                label: menuText(
                  'Diagrams',
                  'Diagramme',
                  'Diagramas',
                  'Diagrammes',
                  'Diagramas'
                ),
                to: '/demo/diagrams'
              },
              {
                label: menuText(
                  'Versions',
                  'Versionen',
                  'Versiones',
                  'Versions',
                  'Versões'
                ),
                to: '/demo/versions'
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
            to: '/demo/openapi',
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
            to: '/demo/bruno',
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
            to: '/demo/wiki',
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
            to: '/demo/terraform',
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
            to: '/demo/openapi/demo/echoconsignment',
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
            to: '/demo/changelog',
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
            image: '/demo/pipeline.svg',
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
                to: '/demo/source',
                display: 'more'
              }
            ]
          },
          {
            label: 'API',
            children: [
              {
                label: 'OpenAPI',
                to: '/demo/openapi',
                icon: 'vscode-icons:file-type-swagger'
              },
              {
                label: 'Bruno',
                to: '/demo/bruno',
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
                to: '/demo/wiki',
                icon: 'lucide:book-open',
                badge: menuText('New', 'Neu', 'Nuevo', 'Nouveau', 'Novo')
              },
              { label: 'Changelog', to: '/demo/changelog', icon: 'lucide:tag' }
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
                to: '/demo/images',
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
                to: '/demo/diagrams',
                icon: 'lucide:workflow'
              }
            ]
          },
          {
            label: 'Infra',
            children: [
              {
                label: 'Terraform/OpenTofu',
                to: '/demo/terraform',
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
                to: '/demo/versions',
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
            image: '/demo/pipeline.svg',
            children: [
              { label: 'OpenAPI', to: '/demo/openapi' },
              { label: 'Bruno', to: '/demo/bruno' }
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
            image: '/demo/screenshot.png',
            children: [
              { label: 'Wiki', to: '/demo/wiki' },
              { label: 'Changelog', to: '/demo/changelog' }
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
            image: '/demo/ornament.png',
            children: [
              {
                label: menuText(
                  'Images',
                  'Bilder',
                  'Imágenes',
                  'Images',
                  'Imagens'
                ),
                to: '/demo/images'
              },
              {
                label: menuText(
                  'Diagrams',
                  'Diagramme',
                  'Diagramas',
                  'Diagrammes',
                  'Diagramas'
                ),
                to: '/demo/diagrams'
              }
            ]
          },
          {
            label: 'Infra',
            image: '/demo/screenshot-dark.png',
            children: [
              { label: 'Terraform/OpenTofu', to: '/demo/terraform' },
              {
                label: menuText(
                  'Versions',
                  'Versionen',
                  'Versiones',
                  'Versions',
                  'Versões'
                ),
                to: '/demo/versions'
              }
            ]
          }
        ]
      }
    ],

    /**
     * kirchDev's own links, here rather than in the layer.
     *
     * The layer ships `links` and `aside.links` EMPTY, on the same principle
     * the footer's legal row settled: a link naming a repository, an issue
     * tracker or a community belongs to whoever runs the site. Shipped as a
     * default, a stranger extending duxt got a "Star on GitHub" that stars
     * duxt and a Discord that is not theirs.
     *
     * The labels reuse the layer's OWN i18n keys, translated in every language
     * duxt ships — that is what those keys are for, and why they stayed behind
     * when the links left.
     */
    // The layer ships this row empty — a repository link belongs to whoever
    // runs the site. Labels written out for the same reason as the sections
    // above: `duxt.defaults.*` is the layer's private namespace, and a
    // consumer reaching into it turns an internal rename into a silent break.
    links: [
      {
        icon: 'simple-icons:github',
        to: 'https://github.com/kirchDev/duxt',
        label: {
          'en-GB': 'Repository',
          'de-DE': 'Repository',
          'es-ES': 'Repositorio',
          'fr-FR': 'Dépôt',
          'pt-PT': 'Repositório'
        }
      }
    ],

    // Also empty in the layer. Its title ("Community") is generic interface text
    // and stays there; the links are kirchDev's own and belong here.
    aside: {
      links: [
        {
          label: {
            'en-GB': 'Star on GitHub',
            'de-DE': 'Auf GitHub mit Stern markieren',
            'es-ES': 'Dar una estrella en GitHub',
            'fr-FR': 'Mettre une étoile sur GitHub',
            'pt-PT': 'Dar uma estrela no GitHub'
          },
          to: 'https://github.com/kirchDev/duxt',
          icon: 'lucide:star',
          external: true
        },
        {
          label: {
            'en-GB': 'Report an issue',
            'de-DE': 'Ein Issue melden',
            'es-ES': 'Informar de un problema',
            'fr-FR': 'Signaler un problème',
            'pt-PT': 'Reportar um problema'
          },
          to: 'https://github.com/kirchDev/duxt/issues/new/choose',
          icon: 'lucide:circle-alert',
          external: true
        },
        {
          label: {
            'en-GB': 'Discord community',
            'de-DE': 'Discord-Community',
            'es-ES': 'Comunidad de Discord',
            'fr-FR': 'Communauté Discord',
            'pt-PT': 'Comunidade no Discord'
          },
          to: 'https://discord.duxt.app/',
          icon: 'simple-icons:discord',
          external: true
        },
        // duxt's published documentation, by its own domain rather than by a
        // path on whatever site is rendering this. That is what makes the entry
        // mean anything in the row it sits in: the three links above take the
        // reader to duxt's repository, its tracker and its community, and a
        // relative `/getting-started` took them back to the page they were
        // already on.
        //
        // Absolute, so `useDuxtLink` passes it through untouched instead of
        // prefixing a locale onto it. `external` only decides the new tab and
        // the arrow, never the routing.
        {
          label: {
            'en-GB': 'Documentation',
            'de-DE': 'Dokumentation',
            'es-ES': 'Documentación',
            'fr-FR': 'Documentation',
            'pt-PT': 'Documentação'
          },
          to: 'https://duxt.app/',
          icon: 'lucide:book-open-text',
          external: true
        }
      ]
    },

    landing: {
      // `{version}` reads this site's `version`, which `nuxt.config.ts` reads
      // out of duxt's own `package.json` — see the note there. Nothing to bump
      // in either file. The pill links to this site's changelog.
      badge: {
        label: {
          'en-GB': '{version} released',
          'de-DE': '{version} veröffentlicht',
          'es-ES': '{version} publicada',
          'fr-FR': '{version} publiée',
          'pt-PT': '{version} publicada'
        },
        icon: 'lucide:rocket',
        // The accent, not the success colour: this pill announces a release,
        // it does not report that something went well. Green reads as a status
        // and pulls harder than the headline underneath it.
        variant: 'default',
        to: '/releases'
      },

      /**
       * The hero copy, written out here rather than inherited.
       *
       * The layer used to ship both as `duxt.defaults.landing.*` keys, which
       * made duxt's own marketing the default headline of every site that
       * extended it. `duxt.defaults.*` translates the interface the layer
       * draws, never content a site writes.
       *
       * The record form rather than a locale file, for the reason the sections
       * above give — and for one more: `llms.txt`, `llms-full.txt` and the feed
       * are Nitro routes with no i18n, and `resolveServerTexts` reads only the
       * LAYER's English messages. A key in a `apps/www/i18n/` file would be printed
       * to a model verbatim; a record resolves to its `en-GB` entry there.
       */
      headline: {
        // NOT "Documentation for Nuxt", which is what stood here and which
        // reads as documentation ABOUT Nuxt — the way "documentation for React"
        // does. duxt is the opposite: a tool that runs ON Nuxt. The framework
        // moved into the first sentence below, where it explains the mechanism
        // instead of naming the subject.
        //
        // And a promise rather than two adjectives: "versioned and multi-repo"
        // was a feature list in the one line every visitor reads.
        'en-GB': 'Versioned docs, from the repositories you already have',
        'de-DE':
          'Versionierte Dokumentation aus den Repositories, die du schon hast',
        'es-ES':
          'Documentación versionada, desde los repositorios que ya tienes',
        'fr-FR':
          'Une documentation versionnée, depuis les dépôts que vous avez déjà',
        'pt-PT':
          'Documentação com versões, a partir dos repositórios que já tens'
      },

      // Also the `<meta name="description">`, the llms.txt blurb and the RSS
      // channel description — one sentence, four readers.
      description: {
        // The headline makes the promise; this says HOW and WHAT COMES WITH IT.
        // The old pair both said "versions" and neither said what a reader
        // actually gets for the one line of config.
        //
        // No Markdown: this string is also the meta description, the llms.txt
        // blurb and the RSS channel description, and none of the three renders
        // a backtick.
        'en-GB':
          'duxt is a Nuxt layer: extend it and your docs/ folder becomes a site, with theme, search, API reference and llms.txt included. Point it at other repositories, or at tags of the same one, and each becomes a version.',
        'de-DE':
          'duxt ist ein Nuxt-Layer: erweitern, und dein docs/-Ordner wird zur Website, mit Theme, Suche, API-Referenz und llms.txt. Zeig damit auf andere Repositories oder auf Tags desselben, und jedes wird zu einer Version.',
        'es-ES':
          'duxt es una capa de Nuxt: extiéndela y tu carpeta docs/ se convierte en un sitio, con tema, búsqueda, referencia de API y llms.txt. Apúntala a otros repositorios, o a etiquetas del mismo, y cada uno se convierte en una versión.',
        'fr-FR':
          "duxt est une couche Nuxt : étendez-la et votre dossier docs/ devient un site, thème, recherche, référence d'API et llms.txt compris. Pointez-la vers d'autres dépôts, ou vers des tags du même, et chacun devient une version.",
        'pt-PT':
          'O duxt é uma camada Nuxt: estende-a e a tua pasta docs/ torna-se um site, com tema, pesquisa, referência de API e llms.txt. Aponta-a para outros repositórios, ou para tags do mesmo, e cada um torna-se uma versão.'
      },

      // How a reader installs the layer. The layer ships none — it does not
      // know what a consumer's project is called — so duxt's own site is where
      // duxt's own command belongs.
      //
      // `pm` is the name the docs' install blocks remember their manager under,
      // so the pick holds there too.
      command: {
        sync: 'pm',
        choices: [
          {
            label: 'pnpm',
            command: 'pnpm dlx nuxi@latest init -t github:kirchDev/duxt-starter'
          },
          {
            label: 'npm',
            command: 'npx nuxi@latest init -t github:kirchDev/duxt-starter'
          },
          {
            label: 'yarn',
            command: 'yarn dlx nuxi@latest init -t github:kirchDev/duxt-starter'
          },
          {
            label: 'bun',
            command: 'bunx nuxi@latest init -t github:kirchDev/duxt-starter'
          }
        ]
      },

      actions: [
        getStarted,
        {
          label: {
            'en-GB': 'Compare tools',
            'de-DE': 'Tools vergleichen',
            'es-ES': 'Comparar herramientas',
            'fr-FR': 'Comparer les outils',
            'pt-PT': 'Comparar ferramentas'
          },
          to: '/getting-started/comparison',
          icon: 'lucide:scale',
          variant: 'outline'
        }
      ],

      /**
       * The numbers under the hero.
       *
       * THREE, because three are true. Every one is checkable on this very
       * site: the line of config is the snippet in the first band, the seven
       * locales are the ones in the language menu, the licence is the file in
       * the repository.
       *
       * A fourth stood here twice and had to go both times. "12 request
       * samples" moves with a config key — seven are on by default, which is
       * the number a reader counts in the try-it window three bands below. "0
       * services to run" was simply false: the MCP route and the search
       * endpoint are Nitro handlers, and a site rendering on demand runs a
       * server like any other Nuxt app.
       *
       * A number nobody can verify is the one thing a landing page must not
       * print, and a fourth column is not worth one.
       */
      stats: [
        {
          value: '1',
          icon: 'lucide:code',
          label: {
            'en-GB': 'line of config',
            'de-DE': 'Zeile Konfiguration',
            'es-ES': 'línea de configuración',
            'fr-FR': 'ligne de configuration',
            'pt-PT': 'linha de configuração'
          }
        },
        {
          value: '7',
          icon: 'lucide:languages',
          label: {
            'en-GB': 'locales shipped',
            'de-DE': 'Sprachen mitgeliefert',
            'es-ES': 'idiomas incluidos',
            'fr-FR': 'langues fournies',
            'pt-PT': 'idiomas incluídos'
          }
        },
        {
          value: 'MIT',
          icon: 'lucide:scale',
          label: {
            'en-GB': 'licensed, open source',
            'de-DE': 'lizenziert, quelloffen',
            'es-ES': 'con licencia, código abierto',
            'fr-FR': 'sous licence, open source',
            'pt-PT': 'licenciado, código aberto'
          }
        }
      ],

      demo: {
        tabs: [
          {
            label: menuText(
              'Versions',
              'Versionen',
              'Versiones',
              'Versions',
              'Versões'
            ),
            icon: 'lucide:git-branch',
            to: '/demo/v2.x/versions'
          }
        ]
      },

      showcase: [
        {
          title: menuText(
            'Set up duxt',
            'duxt einrichten',
            'Configura duxt',
            'Configurer duxt',
            'Configura o duxt'
          ),
          description: menuText(
            'Extend the Nuxt layer in your project and write your pages in Markdown.',
            'Erweitere dein Nuxt-Projekt um den Layer und schreibe deine Seiten in Markdown.',
            'Extiende la capa de Nuxt en tu proyecto y escribe tus páginas en Markdown.',
            'Étendez la couche Nuxt dans votre projet et rédigez vos pages en Markdown.',
            'Estende a camada Nuxt no teu projeto e escreve as páginas em Markdown.'
          ),
          action: {
            label: menuText(
              'Installation',
              'Installation',
              'Instalación',
              'Installation',
              'Instalação'
            ),
            to: '/getting-started/installation'
          },
          demo: {
            type: 'code',
            files: [
              {
                name: 'nuxt.config.ts',
                language: 'typescript',
                code: `export default defineNuxtConfig({
  extends: ['@kirchdev/duxt']
})`
              }
            ]
          }
        },
        {
          title: menuText(
            'Sources and versions',
            'Quellen und Versionen',
            'Fuentes y versiones',
            'Sources et versions',
            'Fontes e versões'
          ),
          description: menuText(
            'Publish from local folders and Git repositories in one site. Group related editions, keep one version per release line, and show readers which lines are current, upcoming or retired.',
            'Veröffentliche Inhalte aus lokalen Ordnern und Git-Repositories auf einer Website. Gruppiere verwandte Editionen, behalte eine Version je Release-Linie und zeige ihren Status an.',
            'Publica desde carpetas locales y repositorios Git en un sitio. Agrupa ediciones relacionadas, conserva una versión por línea de lanzamiento y muestra cuáles están vigentes, próximas o retiradas.',
            'Publiez depuis des dossiers locaux et des dépôts Git sur un même site. Regroupez les éditions, gardez une version par branche de publication et indiquez leur état aux lecteurs.',
            'Publica a partir de pastas locais e repositórios Git num só sítio. Agrupa edições relacionadas, mantém uma versão por linha de lançamento e mostra o estado de cada uma.'
          ),
          action: {
            label: menuText(
              'Configure sources',
              'Quellen konfigurieren',
              'Configura las fuentes',
              'Configurer les sources',
              'Configura as fontes'
            ),
            to: '/sources/sources'
          },
          demo: {
            type: 'component',
            name: 'LandingVersions'
          }
        },
        {
          title: menuText(
            'Writing pages',
            'Seiten schreiben',
            'Escribe páginas',
            'Rédiger des pages',
            'Escreve páginas'
          ),
          description: menuText(
            'Write comparisons with sections and partial support, add maths and callouts, or mark the release that introduced a feature. Open a Mermaid diagram to zoom and pan.',
            'Gliedere Vergleiche in Abschnitte und kennzeichne teilweise Unterstützung. Ergänze Formeln und Hinweise oder markiere, seit welchem Release es eine Funktion gibt. Mermaid-Diagramme lassen sich vergrößern und verschieben.',
            'Divide las comparativas en secciones y marca la compatibilidad parcial. Añade fórmulas y avisos, o indica en qué versión llegó una función. Abre un diagrama Mermaid para ampliarlo y desplazarlo.',
            'Organisez les comparatifs par section et marquez les prises en charge partielles. Ajoutez des formules et des encadrés, ou indiquez la version qui a introduit une fonction. Ouvrez un diagramme Mermaid pour zoomer et vous déplacer.',
            'Organiza comparações por secções e assinala o suporte parcial. Acrescenta fórmulas e avisos ou indica quando chegou uma funcionalidade. Abre um diagrama Mermaid para ampliar e deslocar.'
          ),
          action: {
            label: menuText(
              'Writing components',
              'Komponenten zum Schreiben',
              'Componentes de escritura',
              'Composants de rédaction',
              'Componentes de escrita'
            ),
            to: '/writing/components'
          },
          full: true,
          demo: {
            type: 'component',
            name: 'LandingWriting',
            props: {
              labels: {
                feature: menuText(
                  'Feature',
                  'Funktion',
                  'Función',
                  'Fonction',
                  'Funcionalidade'
                ),
                staticExport: menuText(
                  'Static export',
                  'Statischer Export',
                  'Exportación estática',
                  'Export statique',
                  'Exportação estática'
                ),
                server: menuText(
                  'Server',
                  'Server',
                  'Servidor',
                  'Serveur',
                  'Servidor'
                ),
                output: menuText(
                  'Published files',
                  'Veröffentlichte Dateien',
                  'Archivos publicados',
                  'Fichiers publiés',
                  'Ficheiros publicados'
                ),
                runtime: menuText(
                  'At runtime',
                  'Zur Laufzeit',
                  'En ejecución',
                  'À l’exécution',
                  'Em execução'
                ),
                request: menuText(
                  'Try requests',
                  'Requests ausprobieren',
                  'Probar peticiones',
                  'Essayer des requêtes',
                  'Experimentar pedidos'
                ),
                externalApi: menuText(
                  'Requires a reachable API',
                  'Erfordert eine erreichbare API',
                  'Requiere una API accesible',
                  'Nécessite une API accessible',
                  'Requer uma API acessível'
                ),
                versionsPage: menuText(
                  'Demo versions page',
                  'Versionsseite der Demo',
                  'Página de versiones de la demo',
                  'Page des versions de la démo',
                  'Página de versões da demonstração'
                )
              }
            }
          }
        },
        {
          title: menuText(
            'API reference',
            'API-Referenz',
            'Referencia de API',
            'Référence API',
            'Referência da API'
          ),
          description: menuText(
            'Generate reference pages from OpenAPI, Bruno and tfplugindocs. Try the generated echo operation here. Change the request and its code samples update with it.',
            'Erzeuge Referenzseiten aus OpenAPI, Bruno und tfplugindocs. Probiere hier die generierte Echo-Operation aus. Wenn du den Request änderst, ändern sich auch die Codebeispiele.',
            'Genera páginas de referencia desde OpenAPI, Bruno y tfplugindocs. Prueba aquí la operación de eco generada. Cambia la petición y se actualizarán los ejemplos de código.',
            'Générez des pages de référence depuis OpenAPI, Bruno et tfplugindocs. Testez ici l’opération d’écho générée. Modifiez la requête et les exemples de code se mettent à jour.',
            'Gera páginas de referência a partir de OpenAPI, Bruno e tfplugindocs. Experimenta aqui a operação de eco gerada. Altera o pedido e os exemplos de código acompanham a alteração.'
          ),
          action: {
            label: menuText(
              'Open the echo reference',
              'Echo-Referenz öffnen',
              'Abre la referencia de eco',
              'Ouvrir la référence de l’écho',
              'Abre a referência de eco'
            ),
            to: '/demo/openapi/demo/echoconsignment'
          },
          full: true,
          demo: {
            type: 'operation',
            to: '/demo/openapi/demo/echoconsignment',
            layout: 'columns'
          }
        },
        {
          title: menuText(
            'Machine readers',
            'Maschinenleser',
            'Lectores automáticos',
            'Lecteurs machine',
            'Leitores automáticos'
          ),
          description: menuText(
            'Give models an index at llms.txt, the default-version corpus at llms-full.txt, and Markdown for each page. The MCP route exposes list_pages, list_versions, read_page and search_docs.',
            'Modelle bekommen einen Index unter llms.txt, die Inhalte der Standardversionen unter llms-full.txt und jede Seite als Markdown. Die MCP-Route bietet list_pages, list_versions, read_page und search_docs.',
            'Ofrece a los modelos un índice en llms.txt, el contenido de las versiones predeterminadas en llms-full.txt y cada página en Markdown. La ruta MCP ofrece list_pages, list_versions, read_page y search_docs.',
            'Les modèles disposent d’un index dans llms.txt, du corpus des versions par défaut dans llms-full.txt et de chaque page en Markdown. La route MCP expose list_pages, list_versions, read_page et search_docs.',
            'Dá aos modelos um índice em llms.txt, o corpus das versões predefinidas em llms-full.txt e cada página em Markdown. A rota MCP disponibiliza list_pages, list_versions, read_page e search_docs.'
          ),
          action: {
            label: menuText(
              'Machine-readable docs',
              'Maschinenlesbare Doku',
              'Documentación legible por máquinas',
              'Documentation lisible par les machines',
              'Documentação legível por máquinas'
            ),
            to: '/discovery/ai'
          },
          demo: {
            type: 'frame',
            to: '/llms.txt',
            height: '23rem',
            skeleton: 'text'
          }
        },
        {
          title: menuText(
            'Deploy and checks',
            'Veröffentlichen und prüfen',
            'Publicación y comprobaciones',
            'Déploiement et contrôles',
            'Publicação e verificações'
          ),
          description: menuText(
            'Catch broken links and missing translations before publishing. duxt.app runs on Cloudflare Workers. For a static host, export HTML and the machine-readable files together.',
            'Finde kaputte Links und fehlende Übersetzungen vor der Veröffentlichung. duxt.app läuft auf Cloudflare Workers. Für statisches Hosting exportierst du HTML und maschinenlesbare Dateien gemeinsam.',
            'Detecta enlaces rotos y traducciones ausentes antes de publicar. duxt.app funciona en Cloudflare Workers. Para un alojamiento estático, exporta juntos el HTML y los archivos legibles por máquinas.',
            'Repérez les liens cassés et les traductions manquantes avant de publier. duxt.app tourne sur Cloudflare Workers. Pour un hébergement statique, exportez ensemble le HTML et les fichiers lisibles par les machines.',
            'Deteta ligações quebradas e traduções em falta antes de publicar. O duxt.app corre em Cloudflare Workers. Para alojamento estático, exporta o HTML e os ficheiros legíveis por máquinas em conjunto.'
          ),
          action: {
            label: menuText(
              'Deployment guide',
              'Anleitung zur Veröffentlichung',
              'Guía de publicación',
              'Guide de déploiement',
              'Guia de publicação'
            ),
            to: '/operations/deployment'
          },
          demo: {
            type: 'code',
            files: [
              {
                language: 'bash',
                code: 'nuxt generate'
              }
            ]
          }
        },
        {
          title: menuText(
            'Built with duxt',
            'Mit duxt gebaut',
            'Hecho con duxt',
            'Réalisé avec duxt',
            'Feito com duxt'
          ),
          action: {
            label: menuText(
              'Browse the showcase',
              'Zur Showcase-Übersicht',
              'Explora el escaparate',
              'Voir la galerie',
              'Explora a montra'
            ),
            to: '/showcase'
          },
          full: true,
          demo: {
            type: 'component',
            name: 'LandingShowcaseStrip'
          }
        }
      ],

      highlightsTitle: menuText(
        'Highlights',
        'Highlights',
        'Destacados',
        'Points forts',
        'Destaques'
      ),
      highlightGroups: [
        {
          title: menuText(
            'Reading and finding',
            'Lesen und finden',
            'Leer y encontrar',
            'Lire et trouver',
            'Ler e encontrar'
          ),
          items: [
            {
              title: {
                'en-GB': 'Localised out of the box',
                'de-DE': 'Mehrsprachig ab Werk',
                'es-ES': 'Localizado de fábrica',
                'fr-FR': "Localisé d'origine",
                'pt-PT': 'Localizado de origem'
              },
              description: {
                'en-GB':
                  'Locale fallbacks, hreflang and direction-aware UI; add an RTL locale without forking the theme.',
                'de-DE':
                  'Locale-Fallbacks, hreflang und richtungsbewusste UI; RTL ohne Theme-Fork ergänzen.',
                'es-ES':
                  'Fallbacks de locale, hreflang e interfaz sensible a la dirección; añade RTL sin bifurcar el tema.',
                'fr-FR':
                  'Fallbacks de locale, hreflang et interface sensible au sens ; ajoutez RTL sans forker le thème.',
                'pt-PT':
                  'Fallbacks de locale, hreflang e interface sensível à direção; acrescenta RTL sem fork do tema.'
              },
              icon: 'lucide:languages',
              to: '/sources/languages'
            },
            {
              title: {
                'en-GB': 'Navigation from the content',
                'de-DE': 'Navigation aus dem Inhalt',
                'es-ES': 'Navegación desde el contenido',
                'fr-FR': 'Navigation issue du contenu',
                'pt-PT': 'Navegação a partir do conteúdo'
              },
              description: {
                'en-GB':
                  'Sidebar, breadcrumbs, table of contents and previous or next links share one page tree.',
                'de-DE':
                  'Sidebar, Breadcrumbs, Inhaltsverzeichnis und Vor- oder Zurück-Links teilen einen Seitenbaum.',
                'es-ES':
                  'Barra lateral, migas, índice y enlaces anterior o siguiente comparten un árbol de páginas.',
                'fr-FR':
                  'Barre latérale, fil d’Ariane, sommaire et liens précédent ou suivant partagent le même arbre.',
                'pt-PT':
                  'Barra lateral, breadcrumbs, índice e ligações anterior ou seguinte partilham uma árvore.'
              },
              icon: 'lucide:route',
              to: '/customization/navigation'
            },
            {
              icon: 'lucide:search',
              title: {
                'en-GB': 'Search without a service',
                'de-DE': 'Suche ohne Dienst',
                'es-ES': 'Búsqueda sin servicio',
                'fr-FR': 'Recherche sans service',
                'pt-PT': 'Pesquisa sem serviço'
              },
              description: {
                'en-GB':
                  'Fuzzy and keyboard-first, with source, version, route and excerpts — no separate index to host.',
                'de-DE':
                  'Unscharf und tastaturzuerst, mit Quelle, Version, Route und Auszügen — ohne separaten Index.',
                'es-ES':
                  'Difusa y pensada para teclado, con fuente, versión, ruta y extractos — sin índice separado.',
                'fr-FR':
                  'Floue et pensée clavier, avec source, version, route et extraits — sans index séparé.',
                'pt-PT':
                  'Difusa e pensada para teclado, com fonte, versão, rota e excertos — sem índice separado.'
              },
              to: '/reference/configuration'
            },
            {
              icon: 'lucide:history',
              title: {
                'en-GB': 'Recent pages, ready to return to',
                'de-DE': 'Zuletzt besucht, schnell wieder da',
                'es-ES': 'Páginas recientes, listas para volver',
                'fr-FR': 'Pages récentes, prêtes à retrouver',
                'pt-PT': 'Páginas recentes, prontas a retomar'
              },
              description: {
                'en-GB':
                  'Search opens with the pages this reader visited last, kept locally and capped or disabled by config.',
                'de-DE':
                  'Die Suche öffnet mit den zuletzt besuchten Seiten; lokal gespeichert und per Konfiguration begrenzt oder abschaltbar.',
                'es-ES':
                  'La búsqueda abre con las últimas páginas visitadas, guardadas localmente y limitables o desactivables.',
                'fr-FR':
                  'La recherche s’ouvre sur les dernières pages visitées, conservées localement et configurables.',
                'pt-PT':
                  'A pesquisa abre com as últimas páginas visitadas, guardadas localmente e limitáveis ou desativáveis.'
              },
              to: '/reference/configuration'
            },
            {
              icon: 'lucide:command',
              title: {
                'en-GB': 'Keyboard from the first key',
                'de-DE': 'Tastatur ab der ersten Taste',
                'es-ES': 'Teclado desde la primera tecla',
                'fr-FR': 'Clavier dès la première touche',
                'pt-PT': 'Teclado desde a primeira tecla'
              },
              description: {
                'en-GB':
                  '⌘/Ctrl+K opens search, ? lists optional single-key bindings, and the skip link comes before both.',
                'de-DE':
                  '⌘/Strg+K öffnet die Suche, ? listet optionale Einzeltasten, und der Sprunglink kommt vor beidem.',
                'es-ES':
                  '⌘/Ctrl+K abre la búsqueda, ? lista atajos opcionales de una tecla y el enlace de salto va antes.',
                'fr-FR':
                  '⌘/Ctrl+K ouvre la recherche, ? liste les touches simples optionnelles et le lien d’évitement précède.',
                'pt-PT':
                  '⌘/Ctrl+K abre a pesquisa, ? lista teclas simples opcionais e a ligação de salto vem antes.'
              },
              to: '/customization/keyboard-shortcuts'
            }
          ]
        },
        {
          title: menuText(
            'Content and presentation',
            'Inhalte und Gestaltung',
            'Contenido y presentación',
            'Contenu et présentation',
            'Conteúdo e apresentação'
          ),
          items: [
            {
              title: 'shadcn-vue',
              description: {
                'en-GB':
                  'Components are copied in, not imported. Restyling one is editing a file.',
                'de-DE':
                  'Komponenten werden kopiert, nicht importiert. Umgestalten heißt eine Datei bearbeiten.',
                'es-ES':
                  'Los componentes se copian, no se importan. Rediseñar uno es editar un archivo.',
                'fr-FR':
                  "Les composants sont copiés, pas importés. En restyler un, c'est modifier un fichier.",
                'pt-PT':
                  'Os componentes são copiados, não importados. Redesenhar um é editar um ficheiro.',
                'pt-BR':
                  'Os componentes são copiados, não importados. Redesenhar um é editar um arquivo.'
              },
              icon: 'lucide:palette',
              to: '/customization/theme'
            },
            {
              icon: 'lucide:image',
              title: {
                'en-GB': 'Responsive images that still zoom',
                'de-DE': 'Responsive Bilder, die weiter zoomen',
                'es-ES': 'Imágenes responsivas que conservan el zoom',
                'fr-FR': 'Des images responsives qui zooment encore',
                'pt-PT': 'Imagens responsivas que continuam a ampliar'
              },
              description: {
                'en-GB':
                  'Nuxt Image serves the right size with a visible zoom affordance; SVG and GIF pass through unchanged.',
                'de-DE':
                  'Nuxt Image liefert die passende Größe mit sichtbarem Zoom; SVG und GIF bleiben unverändert.',
                'es-ES':
                  'Nuxt Image sirve el tamaño correcto con zoom visible; SVG y GIF pasan sin cambios.',
                'fr-FR':
                  'Nuxt Image sert la bonne taille avec un zoom visible ; SVG et GIF restent inchangés.',
                'pt-PT':
                  'Nuxt Image serve o tamanho certo com zoom visível; SVG e GIF passam sem alterações.'
              },
              to: '/writing/markdown'
            },
            {
              icon: 'lucide:book-open',
              title: {
                'en-GB': 'A wiki when you need one',
                'de-DE': 'Bei Bedarf ein Wiki',
                'es-ES': 'Una wiki cuando la necesites',
                'fr-FR': 'Un wiki quand il le faut',
                'pt-PT': 'Uma wiki quando precisar'
              },
              description: {
                'en-GB':
                  'One more layer adds wikilinks, categories, infoboxes and backlinks — still written in Markdown and edited through Git.',
                'de-DE':
                  'Ein weiterer Layer bringt Wikilinks, Kategorien, Infoboxen und Rückverweise — weiter in Markdown geschrieben und über Git bearbeitet.',
                'es-ES':
                  'Una capa más añade wikilinks, categorías, infoboxes y retroenlaces — escritos en Markdown y editados con Git.',
                'fr-FR':
                  'Une couche de plus ajoute wikiliens, catégories, infobox et rétroliens — toujours en Markdown et modifiés via Git.',
                'pt-PT':
                  'Mais uma camada acrescenta wikilinks, categorias, infoboxes e retroligações — sempre em Markdown e editados com Git.'
              },
              to: '/content-types/wiki'
            },
            {
              icon: 'lucide:git-commit-horizontal',
              title: {
                'en-GB': 'Who wrote it, and when',
                'de-DE': 'Wer es geschrieben hat, und wann',
                'es-ES': 'Quién lo escribió, y cuándo',
                'fr-FR': 'Qui l’a écrit, et quand',
                'pt-PT': 'Quem o escreveu, e quando'
              },
              description: {
                'en-GB':
                  'Last updated, the contributors and an edit link, read from git, not written by hand.',
                'de-DE':
                  'Zuletzt geändert, die Mitwirkenden und ein Bearbeiten-Link, aus git gelesen, nicht getippt.',
                'es-ES':
                  'Última actualización, los colaboradores y un enlace de edición: leídos de git, no escritos a mano.',
                'fr-FR':
                  'Dernière modification, les contributeurs et un lien d’édition, lus dans git, pas saisis à la main.',
                'pt-PT':
                  'Última atualização, os contribuidores e uma ligação de edição, lidos do git, não escritos à mão.'
              },
              to: '/sources/sources'
            },
            {
              icon: 'lucide:history',
              title: menuText(
                'Changelogs as sections',
                'Changelogs als Abschnitte',
                'Registros de cambios por secciones',
                'Journaux des versions par section',
                'Registos de alterações por secção'
              ),
              description: menuText(
                'Turn release-me and bumpthis changelogs into a browsable release history.',
                'Mache aus Changelogs von release-me und bumpthis eine durchsuchbare Release-Historie.',
                'Convierte los registros de release-me y bumpthis en un historial de versiones navegable.',
                'Transformez les journaux de release-me et bumpthis en un historique des versions à parcourir.',
                'Transforma os registos de release-me e bumpthis num histórico de versões navegável.'
              ),
              to: '/content-types/changelog'
            }
          ]
        },
        {
          title: menuText(
            'Publishing and maintenance',
            'Veröffentlichen und pflegen',
            'Publicación y mantenimiento',
            'Publication et maintenance',
            'Publicação e manutenção'
          ),
          items: [
            {
              title: {
                'en-GB': 'Checked before deploy',
                'de-DE': 'Vor dem Deploy geprüft',
                'es-ES': 'Comprobado antes del despliegue',
                'fr-FR': 'Vérifié avant le déploiement',
                'pt-PT': 'Verificado antes do deploy'
              },
              description: {
                'en-GB':
                  'Dead links, missing anchors and untranslated pages stop or surface in the build.',
                'de-DE':
                  'Tote Links, fehlende Anker und unübersetzte Seiten stoppen den Build oder werden darin sichtbar.',
                'es-ES':
                  'Enlaces muertos, anclas ausentes y páginas sin traducir detienen la build o quedan visibles.',
                'fr-FR':
                  'Liens morts, ancres absentes et pages non traduites arrêtent le build ou y sont signalés.',
                'pt-PT':
                  'Ligações mortas, âncoras em falta e páginas por traduzir param a build ou ficam visíveis nela.',
                'pt-BR':
                  'Links mortos, âncoras ausentes e páginas sem tradução param a build ou ficam visíveis nela.'
              },
              icon: 'lucide:shield-check',
              to: '/operations/build-checks'
            },
            {
              icon: 'lucide:wrench',
              title: {
                'en-GB': 'A devtools panel',
                'de-DE': 'Ein Devtools-Panel',
                'es-ES': 'Un panel de devtools',
                'fr-FR': 'Un panneau devtools',
                'pt-PT': 'Um painel de devtools'
              },
              description: {
                'en-GB':
                  'Which source serves which prefix, which page came from where, what the checks found.',
                'de-DE':
                  'Welche Quelle welches Präfix bedient, woher eine Seite kommt, was die Prüfungen fanden.',
                'es-ES':
                  'Qué fuente sirve qué prefijo, de dónde vino cada página, qué encontraron las comprobaciones.',
                'fr-FR':
                  'Quelle source sert quel préfixe, d’où vient chaque page, ce que les contrôles ont trouvé.',
                'pt-PT':
                  'Que fonte serve que prefixo, de onde veio cada página, o que as verificações encontraram.'
              },
              to: '/operations/devtools'
            },
            {
              icon: 'lucide:share-2',
              title: {
                'en-GB': 'SEO and OG images',
                'de-DE': 'SEO und OG-Bilder',
                'es-ES': 'SEO e imágenes OG',
                'fr-FR': 'SEO et images OG',
                'pt-PT': 'SEO e imagens OG'
              },
              description: {
                'en-GB':
                  'Sitemap, robots, hreflang, schema.org and a rendered card per page, from the Nuxt SEO bundle.',
                'de-DE':
                  'Sitemap, robots, hreflang, schema.org und eine gerenderte Karte je Seite, aus dem Nuxt-SEO-Bundle.',
                'es-ES':
                  'Sitemap, robots, hreflang, schema.org y una tarjeta por página, del paquete Nuxt SEO.',
                'fr-FR':
                  'Sitemap, robots, hreflang, schema.org et une carte rendue par page, issue du bundle Nuxt SEO.',
                'pt-PT':
                  'Sitemap, robots, hreflang, schema.org e um cartão por página, do pacote Nuxt SEO.'
              },
              to: '/discovery/seo'
            },
            {
              icon: 'lucide:signpost',
              title: {
                'en-GB': 'Redirects that survive a rename',
                'de-DE': 'Weiterleitungen, die eine Umbenennung überleben',
                'es-ES': 'Redirecciones que sobreviven a un renombrado',
                'fr-FR': 'Des redirections qui survivent à un renommage',
                'pt-PT': 'Redireções que sobrevivem a uma mudança de nome'
              },
              description: {
                'en-GB':
                  'A moved page names its old path in frontmatter; the build turns the list into route rules.',
                'de-DE':
                  'Eine verschobene Seite nennt ihren alten Pfad im Frontmatter; der Build macht Route-Rules daraus.',
                'es-ES':
                  'Una página movida declara su ruta antigua en el frontmatter; la build las convierte en route rules.',
                'fr-FR':
                  'Une page déplacée déclare son ancien chemin en frontmatter ; le build en fait des route rules.',
                'pt-PT':
                  'Uma página movida declara o seu caminho antigo no frontmatter; a build transforma isso em route rules.'
              },
              to: '/writing/pages'
            },
            {
              icon: 'lucide:megaphone',
              title: {
                'en-GB': 'Announcements when needed',
                'de-DE': 'Ankündigungen, wenn nötig',
                'es-ES': 'Anuncios cuando hacen falta',
                'fr-FR': 'Des annonces quand il le faut',
                'pt-PT': 'Anúncios quando necessários'
              },
              description: {
                'en-GB':
                  'Place, schedule and dismiss release or maintenance notices; nothing renders until one is configured.',
                'de-DE':
                  'Release- oder Wartungshinweise platzieren, planen und schließen; ohne Konfiguration erscheint nichts.',
                'es-ES':
                  'Ubica, programa y cierra avisos de versiones o mantenimiento; sin configuración no aparece nada.',
                'fr-FR':
                  'Placez, planifiez et fermez les avis de version ou maintenance ; rien ne paraît sans configuration.',
                'pt-PT':
                  'Posiciona, agenda e fecha avisos de versão ou manutenção; nada aparece sem configuração.'
              },
              to: '/reference/configuration'
            },
            {
              icon: 'lucide:message-square-quote',
              title: {
                'en-GB': 'Feedback and analytics, provider-neutral',
                'de-DE': 'Feedback und Analytics, provider-neutral',
                'es-ES': 'Opiniones y analítica sin proveedor impuesto',
                'fr-FR': 'Retours et analytics sans fournisseur imposé',
                'pt-PT': 'Feedback e analytics sem provider imposto'
              },
              description: {
                'en-GB':
                  'Send page feedback where you choose and hand reader events to an opt-in callback; duxt transmits nothing by default.',
                'de-DE':
                  'Feedback geht an dein Ziel, Leserereignisse an ein optionales Callback; standardmäßig sendet duxt nichts.',
                'es-ES':
                  'Envía feedback a tu destino y eventos a un callback opcional; duxt no transmite nada por defecto.',
                'fr-FR':
                  'Envoyez les retours où vous voulez et les événements à un callback optionnel ; duxt ne transmet rien par défaut.',
                'pt-PT':
                  'Envia feedback para o teu destino e eventos para um callback opcional; o duxt nada transmite por omissão.'
              },
              to: '/analytics/events'
            },
            {
              icon: 'lucide:refresh-cw',
              title: {
                'en-GB': 'New content without a rebuild',
                'de-DE': 'Neue Inhalte ohne Rebuild',
                'es-ES': 'Contenido nuevo sin recompilar',
                'fr-FR': 'Du contenu neuf sans rebuild',
                'pt-PT': 'Conteúdo novo sem recompilar'
              },
              description: {
                'en-GB':
                  'On a Node server, content bundles publish changed pages while the application keeps running.',
                'de-DE':
                  'Auf einem Node-Server veröffentlichen Content-Bundles geänderte Seiten, während die Anwendung weiterläuft.',
                'es-ES':
                  'En un servidor Node, los paquetes de contenido publican las páginas modificadas mientras la aplicación sigue en marcha.',
                'fr-FR':
                  'Sur un serveur Node, les bundles de contenu publient les pages modifiées pendant que l’application continue de tourner.',
                'pt-PT':
                  'Num servidor Node, os pacotes de conteúdo publicam as páginas alteradas enquanto a aplicação continua a correr.'
              },
              to: '/operations/content-bundles'
            },
            {
              icon: 'lucide:share',
              title: {
                'en-GB': 'Hand a page to an assistant',
                'de-DE': 'Eine Seite an einen Assistenten geben',
                'es-ES': 'Pasar una página a un asistente',
                'fr-FR': 'Donner une page à un assistant',
                'pt-PT': 'Entregar uma página a um assistente'
              },
              description: {
                'en-GB':
                  'Copy it as Markdown or open it in any configured assistant: the same content the site renders.',
                'de-DE':
                  'Als Markdown kopieren oder in einem konfigurierten Assistenten öffnen: derselbe Inhalt wie auf der Seite.',
                'es-ES':
                  'Cópiala como Markdown o ábrela en cualquier asistente configurado: el mismo contenido del sitio.',
                'fr-FR':
                  'Copiez-la en Markdown ou ouvrez-la dans un assistant configuré : le même contenu que le site.',
                'pt-PT':
                  'Copia-a como Markdown ou abre-a num assistente configurado: o mesmo conteúdo do site.'
              },
              to: '/discovery/ai'
            }
          ]
        }
      ],

      closing: {
        title: menuText(
          'Build your docs with duxt',
          'Baue deine Doku mit duxt',
          'Crea tu documentación con duxt',
          'Créez votre documentation avec duxt',
          'Cria a tua documentação com duxt'
        ),
        action: getStarted
      }
    },

    legal: {
      imprint: 'https://kirch.dev/impressum',
      privacyPolicy: 'https://kirch.dev/datenschutz'
    },

    footer: {
      copyright: `© ${new Date().getFullYear()} IT-Dienstleistungen Titus Kirch`
    }
  }
});
