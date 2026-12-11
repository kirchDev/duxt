---
title: duxt-Dokumentation
description: Eine Nuxt-Ebene, die den docs-Ordner eines Repositorys in eine versionierte Dokumentationsseite über mehrere Repositorys verwandelt.
icon: lucide:book-open-text
navigation: false
---

duxt ist eine Nuxt-Ebene für Dokumentationsseiten. Erweitere sie, leg Markdown in `docs/`, und du hast eine Dokumentationsseite mit Navigation, Inhaltsverzeichnis, Suche, Theme, `llms.txt` und einem MCP-Server.

```ts [nuxt.config.ts]
export default defineNuxtConfig({
  extends: ['@kirchdev/duxt']
});
```

Für einen einzelnen `docs/`-Ordner ist diese Zeile die ganze Einrichtung. Du schreibst keine Collection, kein Layout und keine `content.config.ts`. Die [Installation](/getting-started/installation) führt dich von dort zu einer laufenden Seite.

Installiere duxt, schreibe Markdown und komm für das Feature zurück, das du brauchst. Jedes Feature hat eine Seite, mit ihrem Inhaltsverzeichnis rechts.

## Loslegen

Der Weg von einem leeren Ordner zur laufenden Seite, wie Konfiguration zusammengeführt wird, wie duxt gebaut ist und wie es sich mit anderen Werkzeugen vergleicht.

::page-cards{path="/getting-started"}
::

## Seiten schreiben

Seiten, Markdown und die Komponenten, die du hineinschreibst.

::page-cards{path="/writing"}
::

## Quellen und Versionen

Repositorys, Versionen, Sprachen und Editionen.

::page-cards{path="/sources"}
::

## API-Doku und mehr

OpenAPI, Bruno, Changelogs, Terraform-Provider, Wikis und eigene Abschnittstypen.

::page-cards{path="/content-types"}
::

## Anpassen

Theme, Navigation, Tastenkürzel und Erweiterungsebenen.

::page-cards{path="/customization"}
::

## Feedback und Analyse

Seiten-Feedback, Analyse-Ereignisse, Einwilligung und PostHog.

::page-cards{path="/analytics"}
::

## Suche, SEO und KI

SEO, `llms.txt` und MCP, Typesense und Meilisearch.

::page-cards{path="/discovery"}
::

## Bauen und ausliefern

Deployment, Caching, Build-Prüfungen, Devtools, Datenbanken und Content-Bundles.

::page-cards{path="/operations"}
::

## Referenz

Konfigurationsschlüssel, Frontmatter, Quelloptionen, Markdown- und Ebenen-Komponenten, Composables, Routen und die CLI.

::page-cards{path="/reference"}
::

## Über duxt

Icons, Marke, Danksagungen und Abhängigkeitssicherheit.

::page-cards{path="/about"}
::

## Mitwirken

Wie das duxt-Repository aufgebaut ist und wie es geprüft, verzweigt, veröffentlicht und ausgeliefert wird.

::page-cards{path="/contributing"}
::

::callout{type="info" title="Einen Fehler gefunden?"}
Wenn etwas auf diesen Seiten falsch oder veraltet ist, [eröffne ein Issue](https://github.com/kirchDev/duxt/issues).
::
