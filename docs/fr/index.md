---
title: Documentation duxt
description: Une couche Nuxt qui transforme le dossier docs d’un dépôt en site de documentation versionné et multidépôt.
icon: lucide:book-open-text
navigation: false
---

duxt est une couche Nuxt pour les sites de documentation. Étendez-la, placez du Markdown dans `docs/`, et vous avez un site de documentation avec navigation, table des matières, recherche, thème, `llms.txt` et un serveur MCP.

```ts [nuxt.config.ts]
export default defineNuxtConfig({
  extends: ['@kirchdev/duxt']
});
```

Pour un seul dossier `docs/`, cette ligne est toute la configuration. Vous n’écrivez ni collection, ni layout, ni `content.config.ts`. L’[installation](/getting-started/installation) vous mène de là à un site qui tourne.

Installez duxt, écrivez du Markdown, puis revenez pour la fonctionnalité dont vous avez besoin. Chaque fonctionnalité a sa page, avec sa table des matières à droite.

## Démarrer

Le chemin d’un dossier vide à un site qui tourne, la fusion de la configuration, la construction de duxt et sa comparaison avec d’autres outils.

::page-cards{path="/getting-started"}
::

## Rédiger des pages

Les pages, le Markdown et les composants que vous y écrivez.

::page-cards{path="/writing"}
::

## Sources et versions

Dépôts, versions, langues et éditions.

::page-cards{path="/sources"}
::

## Docs d’API et plus

OpenAPI, Bruno, changelogs, fournisseurs Terraform, wikis et vos propres types de section.

::page-cards{path="/content-types"}
::

## Personnaliser

Thème, navigation, raccourcis clavier et couches d’extension.

::page-cards{path="/customization"}
::

## Retours et analyse

Retours sur les pages, événements d’analyse, consentement et PostHog.

::page-cards{path="/analytics"}
::

## Recherche, SEO et IA

SEO, `llms.txt` et MCP, Typesense et Meilisearch.

::page-cards{path="/discovery"}
::

## Compiler et déployer

Déploiement, cache, vérifications de compilation, devtools, bases de données et paquets de contenu.

::page-cards{path="/operations"}
::

## Référence

Clés de configuration, frontmatter, options de source, composants Markdown et de la couche, composables, routes et la CLI.

::page-cards{path="/reference"}
::

## À propos de duxt

Icônes, identité visuelle, remerciements et sécurité des dépendances.

::page-cards{path="/about"}
::

## Contribuer

Comment le dépôt duxt est organisé, vérifié, branché, publié et déployé.

::page-cards{path="/contributing"}
::

::callout{type="info" title="Vous avez trouvé une erreur ?"}
Si quelque chose sur ces pages est faux ou obsolète, [ouvrez une issue](https://github.com/kirchDev/duxt/issues).
::
