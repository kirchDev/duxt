import { showcaseLabels } from '../showcase/messages.ts';

// Theme and navigation belong to the consuming site. Source declarations live
// in the content layer selected by nuxt.config.ts, so Content's build loader
// and Nuxt's runtime app config see the same public or check-only sources.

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
    // exists. `showRepo` keeps the docs source at the root.
    sourceOptions: {
      defaultLocale: 'en-GB',
      // The explicit latest ref owns the root when discovery lists older lines first.
      defaultRef: 'latest',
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
      {
        label: 'Demo',
        to: 'https://demo.duxt.page',
        icon: 'lucide:flask-conical'
      }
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

      // Also used for the meta description, llms.txt and RSS.
      description: menuText(
        'Extend your Nuxt project with duxt and the Markdown in docs/ becomes a site with a theme, search and llms.txt. Bring in other repositories and publish several versions side by side.',
        'Erweitere dein Nuxt-Projekt um duxt und aus den Markdown-Dateien in docs/ wird eine Website mit Theme, Suche und llms.txt. Binde weitere Repositories ein und veröffentliche mehrere Versionen nebeneinander.',
        'Añade duxt a tu proyecto Nuxt y los archivos Markdown de docs/ se convierten en un sitio con tema, búsqueda y llms.txt. Incorpora otros repositorios y publica varias versiones en paralelo.',
        'Ajoutez duxt à votre projet Nuxt pour transformer les fichiers Markdown de docs/ en un site avec un thème, une recherche et un fichier llms.txt. Intégrez d’autres dépôts et publiez plusieurs versions en parallèle.',
        'Adiciona o duxt ao teu projeto Nuxt e os ficheiros Markdown em docs/ tornam-se um site com tema, pesquisa e llms.txt. Integra outros repositórios e publica várias versões em paralelo.'
      ),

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
       * the number a reader counts in the try-it window below. "0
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
            label: menuText('Guide', 'Anleitung', 'Guía', 'Guide', 'Guia'),
            icon: 'lucide:book-open',
            to: '/getting-started/installation'
          }
        ]
      },

      showcase: [
        {
          afterFeatures: true,
          badge: menuText(
            'Setup',
            'Einrichtung',
            'Configuración',
            'Installation',
            'Configuração'
          ),
          icon: 'lucide:package',
          title: menuText(
            'One line, and the folder is a site',
            'Eine Zeile, und der Ordner ist eine Website',
            'Una línea, y la carpeta es un sitio',
            'Une ligne, et le dossier devient un site',
            'Uma linha, e a pasta é um site'
          ),
          description: menuText(
            'Add duxt to your Nuxt project and keep writing Markdown in docs/. The layer supplies the pages, theme and build steps.',
            'Erweitere dein Nuxt-Projekt um duxt und schreibe weiter Markdown in docs/. Der Layer bringt Seiten, Theme und Build-Schritte mit.',
            'Añade duxt a tu proyecto Nuxt y sigue escribiendo Markdown en docs/. La capa aporta las páginas, el tema y los pasos de compilación.',
            'Ajoutez duxt à votre projet Nuxt et continuez à écrire en Markdown dans docs/. La couche fournit les pages, le thème et les étapes de compilation.',
            'Adiciona o duxt ao teu projeto Nuxt e continua a escrever Markdown em docs/. A camada fornece as páginas, o tema e os passos de compilação.'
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
          bullets: [
            {
              icon: 'lucide:folder-open',
              label: menuText(
                'Keep your files in their original repository.',
                'Deine Dateien bleiben im bisherigen Repository.',
                'Conserva los archivos en su repositorio original.',
                'Gardez les fichiers dans leur dépôt d’origine.',
                'Mantém os ficheiros no repositório de origem.'
              )
            },
            {
              icon: 'lucide:file-pen-line',
              label: menuText(
                'Override a component by putting your own at the same path.',
                'Eine Komponente überschreiben heißt: die eigene an denselben Pfad legen.',
                'Sobrescribe un componente colocando el tuyo en la misma ruta.',
                'Remplacez un composant en plaçant le vôtre au même chemin.',
                'Substitui um componente colocando o teu no mesmo caminho.'
              )
            },
            {
              icon: 'lucide:rocket',
              label: menuText(
                'Start with the template or extend an existing app.',
                'Nutze die Vorlage oder erweitere eine bestehende App.',
                'Usa la plantilla o amplía una aplicación existente.',
                'Partez du modèle ou étendez une application existante.',
                'Usa o modelo ou expande uma aplicação existente.'
              )
            }
          ],
          demo: {
            type: 'code',
            files: [
              {
                name: 'nuxt.config.ts',
                language: 'typescript',
                code: `export default defineNuxtConfig({
  extends: ['@kirchdev/duxt']
})
`
              },
              {
                name: 'app/app.config.ts',
                language: 'typescript',
                code: `export default defineAppConfig({
  duxt: {
    title: 'Acme',
    // The folder you already write in.
    sources: [{ path: 'docs' }]
  }
})
`
              }
            ]
          }
        },
        {
          afterFeatures: true,
          badge: menuText('Sources', 'Quellen', 'Fuentes', 'Sources', 'Fontes'),
          icon: 'lucide:git-branch',
          title: menuText(
            'Several repositories, several versions, one list',
            'Mehrere Repositories, mehrere Versionen, eine Liste',
            'Varios repositorios, varias versiones, una lista',
            'Plusieurs dépôts, plusieurs versions, une seule liste',
            'Vários repositórios, várias versões, uma lista'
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
          bullets: [
            {
              icon: 'lucide:git-merge',
              label: menuText(
                'Nuxt Content handles cloning, caching and access to private repositories.',
                'Nuxt Content übernimmt Klonen, Caching und den Zugriff auf private Repositories.',
                'Nuxt Content se encarga de la clonación, la caché y el acceso a repositorios privados.',
                'Nuxt Content gère le clonage, le cache et l’accès aux dépôts privés.',
                'O Nuxt Content trata da clonagem, da cache e do acesso a repositórios privados.'
              )
            },
            {
              icon: 'lucide:link',
              label: menuText(
                'The default version keeps the shortest URL.',
                'Die Standardversion behält die kürzeste URL.',
                'La versión predeterminada conserva la URL más corta.',
                'La version par défaut conserve l’URL la plus courte.',
                'A versão predefinida mantém o URL mais curto.'
              )
            },
            {
              icon: 'lucide:layers',
              label: menuText(
                'The switcher stays on the page you are reading, and says when it does not exist there.',
                'Der Umschalter bleibt auf der Seite, die du liest, und sagt es, wenn es sie dort nicht gibt.',
                'El selector permanece en la página que lees, y avisa cuando allí no existe.',
                'Le sélecteur reste sur la page que vous lisez, et le dit quand elle n’y existe pas.',
                'O seletor permanece na página que está a ler, e avisa quando ela não existe lá.'
              )
            }
          ],
          demo: { type: 'component', name: 'LandingVersions' }
        },
        {
          afterFeatures: true,
          badge: menuText(
            'Writing pages',
            'Seiten schreiben',
            'Escribe páginas',
            'Rédiger des pages',
            'Escreve páginas'
          ),
          icon: 'lucide:pen-line',
          title: menuText(
            'Tables and diagrams, right in your Markdown',
            'Tabellen und Diagramme direkt in deinem Markdown',
            'Tablas y diagramas en el propio Markdown',
            'Des tableaux et des diagrammes dans votre Markdown',
            'Tabelas e diagramas no próprio Markdown'
          ),
          description: menuText(
            'Compare options and show how the parts fit together. Add a formula, a callout or a badge for the release that introduced a feature.',
            'Vergleiche Optionen und zeige, wie die Teile zusammenspielen. Ergänze Formeln, Hinweise oder ein Badge für die Version, die eine Funktion eingeführt hat.',
            'Compara opciones y muestra cómo encajan las piezas. Añade fórmulas, avisos o una insignia con la versión que introdujo una función.',
            'Comparez les options et montrez comment les éléments s’articulent. Ajoutez une formule, un encadré ou un badge indiquant la version qui a introduit une fonction.',
            'Compara opções e mostra como as peças se ligam. Adiciona fórmulas, avisos ou uma etiqueta com a versão que introduziu uma funcionalidade.'
          ),
          bullets: [
            {
              icon: 'lucide:table-2',
              label: menuText(
                'Group rows by topic to compare features side by side.',
                'Gruppiere Zeilen nach Thema, um Funktionen zu vergleichen.',
                'Agrupa las filas por tema para comparar funciones.',
                'Regroupez les lignes par sujet pour comparer les fonctionnalités.',
                'Agrupa as linhas por tema para comparar funcionalidades.'
              )
            },
            {
              icon: 'lucide:circle-minus',
              label: menuText(
                'Select the minus sign to see what partial support means.',
                'Wähle das Minuszeichen, um zu sehen, was teilweise Unterstützung bedeutet.',
                'Pulsa el signo menos para ver qué implica la compatibilidad parcial.',
                'Sélectionnez le signe moins pour voir les limites de la prise en charge.',
                'Seleciona o sinal de menos para ver os limites do suporte parcial.'
              )
            },
            {
              icon: 'lucide:zoom-in',
              label: menuText(
                'Open the Mermaid diagram to zoom and pan.',
                'Öffne das Mermaid-Diagramm zum Zoomen und Verschieben.',
                'Abre el diagrama Mermaid para ampliarlo y desplazarte.',
                'Ouvrez le diagramme Mermaid pour zoomer et vous déplacer.',
                'Abre o diagrama Mermaid para ampliar e deslocar.'
              )
            }
          ],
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
                  'Ausgabe',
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
                  'API testen',
                  'Probar la API',
                  'Tester l’API',
                  'Testar a API'
                ),
                externalApi: menuText(
                  'Requires a reachable API',
                  'Erfordert eine erreichbare API',
                  'Requiere una API accesible',
                  'Nécessite une API accessible',
                  'Requer uma API acessível'
                ),
                table: menuText(
                  'Table',
                  'Tabelle',
                  'Tabla',
                  'Tableau',
                  'Tabela'
                ),
                diagram: menuText(
                  'Diagram',
                  'Diagramm',
                  'Diagrama',
                  'Diagramme',
                  'Diagrama'
                )
              }
            }
          }
        },
        {
          afterFeatures: true,
          badge: menuText(
            'Deploy and checks',
            'Veröffentlichen und prüfen',
            'Publicación y comprobaciones',
            'Déploiement et contrôles',
            'Publicação e verificações'
          ),
          icon: 'lucide:cloud-upload',
          title: menuText(
            'The same docs on a static host or a server',
            'Dieselbe Doku auf statischem Hosting oder dem eigenen Server',
            'La misma documentación en un sitio estático o en un servidor',
            'La même documentation sur un hébergement statique ou un serveur',
            'A mesma documentação num site estático ou num servidor'
          ),
          description: menuText(
            'Catch broken links and missing translations before you publish. Choose the output that fits your host. This site runs on Cloudflare Workers.',
            'Finde defekte Links und fehlende Übersetzungen vor der Veröffentlichung. Wähle die Ausgabe passend zum Hosting. Diese Website läuft auf Cloudflare Workers.',
            'Detecta enlaces rotos y traducciones ausentes antes de publicar. Elige la salida adecuada para tu alojamiento. Este sitio usa Cloudflare Workers.',
            'Repérez les liens cassés et les traductions manquantes avant de publier. Choisissez le format adapté à votre hébergement. Ce site utilise Cloudflare Workers.',
            'Deteta ligações quebradas e traduções em falta antes de publicar. Escolhe o formato adequado ao alojamento. Este site usa Cloudflare Workers.'
          ),
          bullets: [
            {
              icon: 'lucide:globe',
              label: menuText(
                'Set the site URL so exported links point to your domain.',
                'Lege die Website-URL fest, damit exportierte Links auf deine Domain zeigen.',
                'Configura la URL del sitio para que los enlaces apunten a tu dominio.',
                'Définissez l’URL du site pour que les liens utilisent votre domaine.',
                'Define o URL do site para que as ligações apontem para o teu domínio.'
              )
            },
            {
              icon: 'lucide:files',
              label: menuText(
                'Publish HTML, Markdown, RSS and llms.txt from one folder.',
                'Veröffentliche HTML, Markdown, RSS und llms.txt aus einem Ordner.',
                'Publica HTML, Markdown, RSS y llms.txt desde una carpeta.',
                'Publiez HTML, Markdown, RSS et llms.txt depuis un seul dossier.',
                'Publica HTML, Markdown, RSS e llms.txt a partir de uma pasta.'
              )
            },
            {
              icon: 'lucide:server',
              label: menuText(
                'Choose a server build for live requests to /mcp.',
                'Nutze für Anfragen an /mcp einen Server-Build.',
                'Usa una compilación de servidor para las peticiones a /mcp.',
                'Choisissez une compilation serveur pour les requêtes vers /mcp.',
                'Usa uma compilação de servidor para pedidos a /mcp.'
              )
            }
          ],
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
                name: 'nuxt generate',
                language: 'bash',
                code: `NUXT_SITE_URL=https://docs.example.com nuxt generate

# .output/public/
# ├── index.html
# ├── getting-started/
# │   └── installation.md
# ├── llms.txt
# ├── llms-full.txt
# └── rss.xml`
              },
              {
                name: 'nuxt build',
                language: 'bash',
                code: `NUXT_SITE_URL=https://docs.example.com nuxt build
node .output/server/index.mjs`
              }
            ]
          }
        },
        {
          afterFeatures: true,
          tabGroup: {
            title: {
              'en-GB': 'API reference in action',
              'de-DE': 'Referenz, die mitarbeitet',
              'es-ES': 'Una referencia para trabajar con tu API',
              'fr-FR': 'De la référence au premier appel',
              'pt-PT': 'Da referência ao primeiro pedido',
              'pt-BR': 'Da referência à primeira requisição'
            },
            description: {
              'en-GB':
                'Explore the generated reference, send requests from the built-in client and get code samples in your language. There are files for AI models too.',
              'de-DE':
                'Generierte Referenz, ein echter Client, Beispiele in deiner Sprache und Dateien für Modelle.',
              'es-ES':
                'Consulta la referencia generada, envía peticiones desde el cliente y copia ejemplos en tu lenguaje. También hay archivos para modelos de lenguaje.',
              'fr-FR':
                'Parcourez la référence générée, testez une requête avec le client intégré et copiez le code dans votre langage. Des fichiers sont aussi prévus pour les modèles de langage.',
              'pt-PT':
                'Consulta a referência gerada, envia pedidos pelo cliente integrado e copia exemplos na tua linguagem. Há também ficheiros para modelos de linguagem.',
              'pt-BR':
                'Consulte a referência gerada, envie requisições pelo cliente integrado e copie exemplos na sua linguagem. Há também arquivos para modelos de linguagem.'
            }
          },
          badge: menuText(
            'Generated reference',
            'Generierte Referenz',
            'Referencia generada',
            'Référence générée',
            'Referência gerada'
          ),
          icon: 'lucide:plug',
          title: menuText(
            'Reference from the artefacts you already ship',
            'Referenz aus den Artefakten, die du schon auslieferst',
            'Referencia desde los artefactos que ya publicas',
            'Une référence depuis les artefacts que vous livrez déjà',
            'Referência a partir dos artefactos que já publicas'
          ),
          description: menuText(
            'Add the API reference or Terraform layer to publish your existing files alongside your guides. Readers can search and switch versions across both.',
            'Mit dem API-Referenz- oder Terraform-Layer veröffentlichst du vorhandene Dateien neben deinen Anleitungen. Suche und Versionswechsel funktionieren in beiden Bereichen.',
            'Añade la capa de referencia de API o la de Terraform para publicar los archivos junto a tus guías. La búsqueda y el cambio de versión funcionan en ambos casos.',
            'Ajoutez la couche de référence API ou celle de Terraform pour publier vos fichiers à côté des guides. La recherche et le sélecteur de version couvrent les deux.',
            'Adiciona a camada de referência da API ou a do Terraform para publicar os ficheiros junto dos guias. A pesquisa e a mudança de versão funcionam em ambos.'
          ),
          action: {
            label: menuText(
              'How generated reference works',
              'So funktioniert generierte Referenz',
              'Cómo funciona la referencia generada',
              'Comment fonctionne la référence générée',
              'Como funciona a referência gerada'
            ),
            to: '/content-types/section-types'
          },
          bullets: [
            {
              icon: 'lucide:braces',
              label: menuText(
                'OpenAPI supplies operations, schemas, examples and security models.',
                'OpenAPI liefert Operationen, Schemas, Beispiele und Security-Modelle.',
                'OpenAPI aporta operaciones, schemas, ejemplos y modelos de seguridad.',
                'OpenAPI fournit opérations, schémas, exemples et modèles de sécurité.',
                'O OpenAPI fornece operações, schemas, exemplos e modelos de segurança.'
              )
            },
            {
              icon: 'lucide:folder-tree',
              label: menuText(
                'Bruno preserves request folders, docs and variables, and offers a redacted download.',
                'Bruno erhält Request-Ordner, Doku und Variablen und bietet einen bereinigten Download.',
                'Bruno conserva carpetas, documentación y variables y ofrece una descarga depurada.',
                'Bruno conserve dossiers, documentation et variables, avec un téléchargement expurgé.',
                'O Bruno preserva pastas, documentação e variáveis e oferece um download expurgado.'
              )
            },
            {
              icon: 'lucide:file-code-2',
              label: menuText(
                'tfplugindocs keeps provider categories and headings instead of flattening its Markdown tree.',
                'tfplugindocs behält Provider-Kategorien und Überschriften, statt den Markdown-Baum zu glätten.',
                'tfplugindocs conserva categorías y encabezados del provider sin aplanar el árbol Markdown.',
                'tfplugindocs conserve catégories et titres du provider sans aplatir l’arbre Markdown.',
                'O tfplugindocs conserva categorias e títulos do provider sem achatar a árvore Markdown.'
              )
            }
          ],
          demo: {
            type: 'code',
            files: [
              {
                name: 'openapi.yaml',
                language: 'yaml',
                code: `openapi: 3.1.0
info:
  title: Acme API
  version: 2.4.0
paths:
  /widgets:
    get:
      operationId: listWidgets
      responses:
        '200':
          description: A list of widgets
`
              },
              {
                name: 'list-widgets.bru',
                language: 'text',
                code: `meta {
  name: List widgets
  type: http
  seq: 1
}

get {
  url: {{baseUrl}}/widgets
  body: none
  auth: inherit
}
`
              },
              {
                name: 'docs/resources/widget.md',
                language: 'markdown',
                code: `---
page_title: acme_widget Resource
subcategory: Widgets
---

# acme_widget (Resource)

Creates and manages an Acme widget.
`
              }
            ]
          }
        },
        {
          tabGroup: true,
          badge: menuText(
            'Try it',
            'Ausprobieren',
            'Pruébalo',
            'Essayer',
            'Experimentar'
          ),
          icon: 'lucide:send',
          title: menuText(
            'A client that sends the real request',
            'Ein Client, der den echten Request schickt',
            'Un cliente que envía la petición real',
            'Un client qui envoie la vraie requête',
            'Um cliente que envia o pedido real'
          ),
          description: menuText(
            'Try the client that comes with each OpenAPI operation. Change the reference or shipping method and send the request to the echo endpoint on this site.',
            'Probiere den Client aus, den jede OpenAPI-Operation mitbringt. Ändere Referenz oder Versandart und schicke die Anfrage an den Echo-Endpunkt dieser Website.',
            'Prueba el cliente de cada operación OpenAPI. Cambia la referencia o el método de envío y envía la petición al servicio de eco de este sitio.',
            'Essayez le client fourni pour chaque opération OpenAPI. Modifiez la référence ou le mode de transport et envoyez la requête au service d’écho de ce site.',
            'Experimenta o cliente de cada operação OpenAPI. Altera a referência ou o modo de transporte e envia o pedido ao serviço de eco deste site.'
          ),
          action: {
            label: menuText(
              'Open the echo reference',
              'Echo-Referenz öffnen',
              'Abre la referencia de eco',
              'Ouvrir la référence de l’écho',
              'Abre a referência de eco'
            ),
            to: 'https://demo.duxt.page/openapi/demo/echoconsignment',
            external: true
          },
          bullets: [
            {
              icon: 'lucide:braces',
              label: menuText(
                'Edit the form or switch to the JSON body.',
                'Bearbeite das Formular oder wechsle zur JSON-Ansicht.',
                'Edita el formulario o cambia al cuerpo JSON.',
                'Modifiez le formulaire ou passez au corps JSON.',
                'Edita o formulário ou muda para o corpo JSON.'
              )
            },
            {
              icon: 'lucide:key-round',
              label: menuText(
                'Use the sample token. The browser sends it directly to the chosen server.',
                'Nutze das Beispiel-Token. Der Browser sendet es direkt an den gewählten Server.',
                'Usa el token de ejemplo. El navegador lo envía directamente al servidor elegido.',
                'Utilisez le jeton d’exemple. Le navigateur l’envoie directement au serveur choisi.',
                'Usa o token de exemplo. O navegador envia-o diretamente ao servidor escolhido.'
              )
            },
            {
              icon: 'lucide:send',
              label: menuText(
                'The echo returns your values with an ID and a timestamp.',
                'Die Antwort enthält deine Eingaben mit ID und Zeitstempel.',
                'La respuesta devuelve tus datos con un identificador y una marca de tiempo.',
                'La réponse reprend vos valeurs avec un identifiant et un horodatage.',
                'A resposta devolve os teus dados com um identificador e uma marca de tempo.'
              )
            }
          ],
          full: true,
          demo: {
            type: 'operation',
            to: '/demo/openapi/demo/echoconsignment',
            samples: {
              badge: menuText(
                'In your stack',
                'In deinem Stack',
                'En tu stack',
                'Dans votre stack',
                'Na tua stack'
              ),
              icon: 'lucide:terminal',
              title: menuText(
                'The same request, in your own language',
                'Derselbe Request, in deiner Sprache',
                'La misma petición, en tu propio lenguaje',
                'La même requête, dans votre langage',
                'O mesmo pedido, na tua linguagem'
              ),
              description: menuText(
                'Choose a language or client to copy the request. The sample updates as you edit the token or request body.',
                'Wähle eine Sprache oder einen Client, um den Request zu kopieren. Änderungen am Token oder am Request-Body erscheinen direkt im Beispiel.',
                'Elige un lenguaje o cliente para copiar la petición. El ejemplo se actualiza al editar el token o el cuerpo de la petición.',
                'Choisissez un langage ou un client pour copier la requête. L’exemple se met à jour lorsque vous modifiez le jeton ou le corps de la requête.',
                'Escolhe uma linguagem ou um cliente para copiar o pedido. O exemplo é atualizado quando alteras o token ou o corpo do pedido.'
              ),
              action: {
                label: menuText(
                  'Request samples',
                  'Request-Beispiele',
                  'Ejemplos de petición',
                  'Exemples de requête',
                  'Exemplos de pedido'
                ),
                to: '/content-types/openapi',
                // The default edition comes from a release tag. Each translation
                // has its own heading ID, including both Portuguese locales.
                anchor: menuText(
                  'choose-the-request-samples',
                  'die-request-beispiele-wählen',
                  'elegir-los-ejemplos-de-petición',
                  'choisir-les-exemples-de-requête',
                  'escolher-os-exemplos-de-pedido'
                )
              },
              bullets: [
                {
                  icon: 'lucide:refresh-cw',
                  label: menuText(
                    'Switch from cURL to Python without retyping the request.',
                    'Wechsle von cURL zu Python, ohne die Anfrage neu einzugeben.',
                    'Pasa de cURL a Python sin volver a escribir la petición.',
                    'Passez de cURL à Python sans ressaisir la requête.',
                    'Muda de cURL para Python sem voltar a escrever o pedido.'
                  )
                },
                {
                  icon: 'lucide:list-plus',
                  label: menuText(
                    'Choose the samples you offer or add your own with requestSamples.',
                    'Wähle die Beispiele aus oder ergänze eigene mit requestSamples.',
                    'Elige los ejemplos que ofreces o añade los tuyos con requestSamples.',
                    'Choisissez les exemples proposés ou ajoutez les vôtres avec requestSamples.',
                    'Escolhe os exemplos que ofereces ou adiciona os teus com requestSamples.'
                  )
                }
              ]
            }
          }
        },
        {
          tabGroup: true,
          badge: menuText(
            'Machine readers',
            'Maschinenleser',
            'Lectores automáticos',
            'Lecteurs machine',
            'Leitores automáticos'
          ),
          icon: 'lucide:bot',
          title: menuText(
            'Written for the model reading it too',
            'Auch für das Modell geschrieben, das mitliest',
            'Escrita también para el modelo que la lee',
            'Écrite aussi pour le modèle qui la lit',
            'Escrita também para o modelo que a lê'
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
          bullets: [
            {
              icon: 'lucide:file-text',
              label: menuText(
                'Export the text files alongside the HTML pages.',
                'Exportiere die Textdateien zusammen mit den HTML-Seiten.',
                'Exporta los archivos de texto junto con las páginas HTML.',
                'Exportez les fichiers texte avec les pages HTML.',
                'Exporta os ficheiros de texto com as páginas HTML.'
              )
            },
            {
              icon: 'lucide:clipboard-copy',
              label: menuText(
                'Copy a page as Markdown or open it in an assistant.',
                'Kopiere eine Seite als Markdown oder öffne sie in einem Assistenten.',
                'Copia una página como Markdown o ábrela en un asistente.',
                'Copiez une page en Markdown ou ouvrez-la dans un assistant.',
                'Copia uma página em Markdown ou abre-a num assistente.'
              )
            },
            {
              icon: 'lucide:plug-zap',
              label: menuText(
                'Connect an MCP client to /mcp to search the published versions.',
                'Verbinde einen MCP-Client mit /mcp, um die veröffentlichten Versionen zu durchsuchen.',
                'Conecta un cliente MCP a /mcp para buscar en las versiones publicadas.',
                'Connectez un client MCP à /mcp pour rechercher dans les versions publiées.',
                'Liga um cliente MCP a /mcp para pesquisar nas versões publicadas.'
              )
            }
          ],
          demo: {
            type: 'frame',
            to: '/llms.txt',
            height: '28rem',
            skeleton: 'text'
          }
        },
        {
          badge: menuText(
            'Showcase',
            'Showcase',
            'Escaparate',
            'Galerie',
            'Montra'
          ),
          icon: 'lucide:panels-top-left',
          title: menuText(
            'Built with duxt',
            'Mit duxt gebaut',
            'Hecho con duxt',
            'Réalisé avec duxt',
            'Feito com duxt'
          ),
          description: menuText(
            'Explore live documentation sites built with duxt.',
            'Entdecke veröffentlichte Dokumentationen, die mit duxt gebaut wurden.',
            'Explora sitios de documentación publicados con duxt.',
            'Découvrez des sites de documentation publiés avec duxt.',
            'Explora sítios de documentação publicados com duxt.'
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
          afterFeatures: true,
          demo: { type: 'component', name: 'LandingShowcaseStrip' }
        }
      ],

      featuresTitle: {
        'en-GB': 'What duxt brings to your docs',
        'de-DE': 'Was duxt für deine Dokumentation mitbringt',
        'es-ES': 'Qué aporta duxt a tu documentación',
        'fr-FR': 'Ce que duxt apporte à votre documentation',
        'pt-PT': 'O que o duxt traz à tua documentação',
        'pt-BR': 'O que o duxt traz para a sua documentação'
      },
      features: [
        {
          title: {
            'en-GB': "Extend, don't scaffold",
            'de-DE': 'Erweitern statt generieren',
            'es-ES': 'Extender, no generar',
            'fr-FR': 'Étendre, pas générer',
            'pt-PT': 'Estender, não gerar'
          },
          description: {
            'en-GB':
              'One line in nuxt.config.ts adds the theme, pages and components. To override a file, put your own at the same path.',
            'de-DE':
              'Eine Zeile in nuxt.config.ts bringt Theme, Seiten und Komponenten. Eine Datei ersetzt du, indem du deine eigene an denselben Pfad legst.',
            'es-ES':
              'Con una línea en nuxt.config.ts tienes el tema, las páginas y los componentes. Para sustituir un archivo, coloca el tuyo en la misma ruta.',
            'fr-FR':
              'Une ligne dans nuxt.config.ts suffit pour ajouter le thème, les pages et les composants. Pour remplacer un fichier, placez le vôtre au même emplacement.',
            'pt-PT':
              'Uma linha em nuxt.config.ts dá-te o tema, as páginas e os componentes. Para substituíres um ficheiro, coloca o teu no mesmo caminho.',
            'pt-BR':
              'Uma linha em nuxt.config.ts adiciona o tema, as páginas e os componentes. Para substituir um arquivo, coloque o seu no mesmo caminho.'
          },
          icon: 'lucide:package',
          to: '/getting-started/installation'
        },
        {
          title: {
            'en-GB': 'Sources as a list',
            'de-DE': 'Quellen als Liste',
            'es-ES': 'Fuentes como una lista',
            'fr-FR': 'Les sources comme une liste',
            'pt-PT': 'Fontes como uma lista'
          },
          description: {
            'en-GB':
              'Add each folder or repository to sources. duxt creates the collections for each version.',
            'de-DE':
              'Jeder Ordner und jedes Repository ist ein Eintrag in sources. Collections pro Version legst du nicht selbst an.',
            'es-ES':
              'Añade cada carpeta o repositorio a sources. duxt crea las colecciones de cada versión.',
            'fr-FR':
              'Ajoutez chaque dossier ou dépôt à la liste sources. duxt crée les collections de chaque version.',
            'pt-PT':
              'Acrescenta cada pasta ou repositório à lista sources. O duxt cria as coleções de cada versão.',
            'pt-BR':
              'Adicione cada pasta ou repositório à lista sources. O duxt cria as coleções de cada versão.'
          },
          icon: 'lucide:git-branch',
          to: '/sources/sources'
        },
        {
          title: {
            'en-GB': 'Versions that switch',
            'de-DE': 'Versionen zum Umschalten',
            'es-ES': 'Versiones conmutables',
            'fr-FR': 'Des versions commutables',
            'pt-PT': 'Versões comutáveis'
          },
          description: {
            'en-GB':
              'duxt reads the repository’s release tags and can keep one release per minor or major series. Switch versions and you stay on the same page if it exists there.',
            'de-DE':
              'duxt liest die Releases eines Repositorys und behält auf Wunsch eine Version je Minor- oder Major-Linie. Beim Wechsel bleibst du auf derselben Seite, sofern es sie dort gibt.',
            'es-ES':
              'duxt lee las etiquetas del repositorio y puede conservar una versión por serie menor o mayor. Al cambiar de versión, sigues en la misma página si existe en esa versión.',
            'fr-FR':
              'duxt lit les tags du dépôt et peut retenir une version par branche mineure ou majeure. Quand vous changez de version, vous restez sur la même page si elle existe.',
            'pt-PT':
              'O duxt lê as etiquetas do repositório e pode guardar uma versão por série minor ou major. Ao mudares de versão, ficas na mesma página se ela existir nessa versão.',
            'pt-BR':
              'O duxt lê as tags do repositório e pode manter uma versão por série minor ou major. Ao trocar de versão, você continua na mesma página se ela existir na versão escolhida.'
          },
          icon: 'lucide:layers',
          to: '/sources/versions'
        },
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
              'If there’s no translation, duxt shows the page in the default language. The same theme works for right-to-left languages.',
            'de-DE':
              'Fehlt eine Übersetzung, zeigt duxt die Seite in der Standardsprache. Sprachen, die von rechts nach links laufen, brauchen kein eigenes Theme.',
            'es-ES':
              'Si falta una traducción, duxt muestra la página en el idioma predeterminado. El mismo tema sirve para los idiomas que se escriben de derecha a izquierda.',
            'fr-FR':
              'Si une traduction manque, duxt affiche la page dans la langue par défaut. Le même thème convient aux langues qui s’écrivent de droite à gauche.',
            'pt-PT':
              'Se faltar uma tradução, o duxt mostra a página no idioma predefinido. O mesmo tema serve para línguas que se escrevem da direita para a esquerda.',
            'pt-BR':
              'Se faltar uma tradução, o duxt exibe a página no idioma padrão. O mesmo tema funciona para idiomas escritos da direita para a esquerda.'
          },
          icon: 'lucide:languages',
          to: '/sources/languages'
        },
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
              'The build warns about broken internal links and missing anchors. It also lists pages that still need translating.',
            'de-DE':
              'Der Build warnt vor toten internen Links und fehlenden Ankern. Er listet auch auf, welche Seiten noch nicht übersetzt sind.',
            'es-ES':
              'La compilación avisa de los enlaces internos rotos y de las anclas que faltan. También enumera las páginas pendientes de traducción.',
            'fr-FR':
              'La compilation signale les liens internes cassés et les ancres manquantes. Elle indique aussi les pages qui restent à traduire.',
            'pt-PT':
              'A compilação avisa-te de ligações internas quebradas e de âncoras em falta. Também lista as páginas que faltam traduzir.',
            'pt-BR':
              'O build avisa sobre links internos quebrados e âncoras ausentes. Também lista as páginas que ainda precisam de tradução.'
          },
          icon: 'lucide:shield-check',
          to: '/operations/build-checks'
        },
        {
          title: 'shadcn-vue',
          description: {
            'en-GB':
              'The theme components are shadcn-vue files. To restyle a component, edit its file without changing the theme package.',
            'de-DE':
              'Die Theme-Komponenten sind shadcn-vue-Dateien. Für ein anderes Aussehen änderst du eine Datei, kein Theme-Paket.',
            'es-ES':
              'Los componentes del tema son archivos de shadcn-vue. Para cambiar el aspecto de uno, edita su archivo sin tocar el paquete del tema.',
            'fr-FR':
              'Les composants du thème sont des fichiers shadcn-vue. Pour changer l’aspect d’un composant, modifiez son fichier sans toucher au paquet du thème.',
            'pt-PT':
              'Os componentes do tema são ficheiros shadcn-vue. Para mudares o aspeto de um componente, edita o respetivo ficheiro sem mexer no pacote do tema.',
            'pt-BR':
              'Os componentes do tema são arquivos do shadcn-vue. Para mudar o visual de um componente, edite o arquivo dele sem mexer no pacote do tema.'
          },
          icon: 'lucide:palette',
          to: '/customization/theme'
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
              'The page tree supplies the sidebar, breadcrumbs and previous and next links. Page headings form the table of contents. You don’t need a separate menu file.',
            'de-DE':
              'Sidebar, Breadcrumbs und die Links zur vorigen und nächsten Seite kommen aus einem Seitenbaum. Das Inhaltsverzeichnis entsteht aus den Überschriften. Eine eigene Menüdatei brauchst du nicht.',
            'es-ES':
              'Del árbol de páginas salen la barra lateral, las migas de pan y los enlaces a la página anterior y a la siguiente. Los encabezados forman el índice. No necesitas un archivo de menú.',
            'fr-FR':
              'L’arborescence des pages fournit la barre latérale, le fil d’Ariane et les liens vers les pages précédente et suivante. Les titres de la page forment le sommaire. Aucun fichier de menu à créer.',
            'pt-PT':
              'A árvore de páginas define a barra lateral, o caminho de navegação e as ligações às páginas anterior e seguinte. Os títulos da página formam o índice. Não precisas de um ficheiro de menu.',
            'pt-BR':
              'A árvore de páginas define a barra lateral, a trilha de navegação e os links para as páginas anterior e seguinte. Os títulos da página formam o sumário. Você não precisa de um arquivo de menu separado.'
          },
          icon: 'lucide:route',
          to: '/customization/navigation'
        },
        {
          title: {
            'en-GB': 'Machine-readable',
            'de-DE': 'Maschinenlesbar',
            'es-ES': 'Legible por máquinas',
            'fr-FR': 'Lisible par une machine',
            'pt-PT': 'Legível por máquinas'
          },
          description: {
            'en-GB':
              'llms.txt, the Markdown for each documentation page and four MCP tools all draw on the same published content.',
            'de-DE':
              'llms.txt, die Markdown-Fassung jeder Doku-Seite und vier MCP-Werkzeuge greifen auf dieselben veröffentlichten Inhalte zu.',
            'es-ES':
              'llms.txt, la versión en Markdown de cada página de documentación y cuatro herramientas MCP usan el mismo contenido publicado.',
            'fr-FR':
              'Le fichier llms.txt, la version Markdown de chaque page de documentation et quatre outils MCP s’appuient sur le même contenu publié.',
            'pt-PT':
              'O ficheiro llms.txt, a versão em Markdown de cada página da documentação e quatro ferramentas MCP usam o mesmo conteúdo publicado.',
            'pt-BR':
              'O arquivo llms.txt, a versão em Markdown de cada página da documentação e quatro ferramentas MCP usam o mesmo conteúdo publicado.'
          },
          icon: 'lucide:bot',
          to: '/discovery/ai'
        }
      ],

      highlightsTitle: menuText(
        'The publishing system around your content',
        'Das Veröffentlichungssystem rund um deine Inhalte',
        'El sistema de publicación alrededor de tu contenido',
        'Le système de publication autour de votre contenu',
        'O sistema de publicação em torno do teu conteúdo'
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
            }
          ]
        }
      ]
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
