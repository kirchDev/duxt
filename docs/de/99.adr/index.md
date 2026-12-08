---
title: Entscheidungen
description: Das Entscheidungsprotokoll — jede Architekturentscheidung, die für duxt festgehalten wurde.
icon: lucide:gavel
redirectFrom:
  - /adr/decision-log
---

Eine Entscheidung verdient ein ADR, wenn sie spätere Arbeit einschränkt und ihre
Begründung sonst verloren ginge: eine Wahl zwischen echten Alternativen, eine
Konvention, der jeder Teil des Projekts folgen muss, eine Abwägung, die wie ein
Fehler aussieht, bis man den Grund kennt. Aufzeichnungen werden nur angehängt —
eine umgekehrte Entscheidung wird als neues ADR geschrieben, das das alte
ablöst, nie als Änderung daran.

| ADR                                                              | Entscheidung                                      | Status   | Datum      |
| :--------------------------------------------------------------- | :------------------------------------------------ | :------- | :--------- |
| [ADR-0001](/adr/0001-build-duxt-as-a-layer-carrying-a-module)     | duxt als Ebene bauen, die ein Modul trägt         | accepted | 2026-09-06 |
| [ADR-0002](/adr/0002-generate-the-collections-from-one-source-list) | Die Collections aus einer Quellenliste erzeugen | accepted | 2026-09-06 |
| [ADR-0003](/adr/0003-decide-the-url-prefixes-at-build-time)       | Die URL-Präfixe zur Build-Zeit entscheiden       | accepted | 2026-09-06 |
| [ADR-0004](/adr/0004-render-markdown-components-with-mdc)         | Markdown-Komponenten mit MDC rendern             | accepted | 2026-09-06 |
| [ADR-0005](/adr/0005-ship-the-layer-without-owner-specific-links) | Die Ebene ohne betreiberspezifische Links ausliefern | accepted | 2026-09-06 |
| [ADR-0006](/adr/0006-rebuild-on-a-schedule-rather-than-refresh-at-runtime) | Nach Zeitplan neu bauen statt zur Laufzeit aktualisieren | accepted | 2026-09-06 |
| [ADR-0007](/adr/0007-serve-translations-as-collections-of-their-own) | Übersetzungen als eigene Collections ausliefern | accepted | 2026-09-06 |
| [ADR-0008](/adr/0008-build-the-theme-on-owned-shadcn-vue-components) | Das Theme auf eigenen shadcn-vue-Komponenten bauen | accepted | 2026-09-08 |
| [ADR-0009](/adr/0009-take-the-seo-stack-from-the-nuxt-seo-bundle) | Den SEO-Unterbau aus dem Nuxt-SEO-Bündel nehmen | accepted | 2026-09-08 |
| [ADR-0010](/adr/0010-keep-contents-per-collection-search-as-the-default) | Die Suche pro Collection von Content als Standard behalten | accepted | 2026-09-12 |
| [ADR-0011](/adr/0011-host-the-provider-layers-in-a-turborepo-monorepo) | Die Provider-Ebenen in einem Turborepo-Monorepo führen | accepted | 2026-09-15 |
| [ADR-0012](/adr/0012-load-the-nuxt-seo-modules-by-name) | Die Nuxt-SEO-Module einzeln laden | accepted | 2026-10-29 |
| [ADR-0013](/adr/0013-load-content-bundles-at-runtime) | Content-Bundles zur Laufzeit laden | accepted | 2026-11-04 |
| [ADR-0014](/adr/0014-load-integration-contributions-only-at-build-time) | Integrationsbeiträge nur beim Build laden | accepted | 2026-11-07 |
| [ADR-0015](/adr/0015-group-alternative-sources-as-editions) | Alternative Quellen als Editionen gruppieren | accepted | 2026-12-03 |
| [ADR-0016](/adr/0016-draw-the-core-boundary-at-what-every-site-has) | Die Kerngrenze bei dem ziehen, was jede Site hat | accepted | 2026-12-02 |
| [ADR-0017](/adr/0017-publish-the-changelog-once) | Den Changelog einmal veröffentlichen | accepted | 2026-12-04 |
| [ADR-0018](/adr/0018-release-the-packages-on-one-version-line) | Die Pakete auf einer Versionslinie veröffentlichen | accepted | 2026-12-07 |
