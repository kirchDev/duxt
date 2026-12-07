---
title: Die Provider-Ebenen in einem Turborepo-Monorepo führen
description: 'Die Ebene zieht nach packages/duxt und die Website nach apps/www, jedes veröffentlichte Paket versioniert und taggt für sich als <name>@vX.Y.Z, und die in #74 und #75 festgehaltene Entscheidung für eigene Repositories ist abgelöst.'
status: accepted
date: 2026-09-15
navigation: false
---

Löst teilweise ab:
[ADR-0001](/adr/0001-build-duxt-as-a-layer-carrying-a-module). Die Layer bleibt
eine Nuxt-Layer mit eigenen Modulen; sie liegt nicht mehr in der Wurzel des
Repositorys.

::callout{type="info"}
**Teilweise abgelöst durch**
[ADR-0018](/adr/0018-release-the-packages-on-one-version-line): Das Monorepo,
sein Aufbau und die Komponenten-Tags bleiben; die Pakete teilen sich eine
Versionslinie, und release-me ersetzt release-please.
::

## Kontext

#74 und #75 haben jeweils entschieden, dass die offiziellen Such-Provider als
unabhängig veröffentlichte Begleit-Ebenen **in eigenen Repositories** erscheinen
— `@kirchdev/duxt-typesense`, `@kirchdev/duxt-meilisearch`. Keines dieser
Repositories existiert, und ein neues Open-Source-Repository ist hier nicht einen
Befehl entfernt: Es wird über OpenTofu bereitgestellt und trägt danach die
vollständige Meta-Ebene selbst — Workflow-Stubs, release-please, Dependabot,
CodeQL, eine Lizenz, eine README und eine Agenten-Konfiguration. Das ist der
dauerhafte Preis zweier dünner Adapter über genau einem Build-Hook.

Der Vertrag, den beide nutzen, `duxt:search:records`, liegt in diesem
Repository. Über drei Repositories verteilt würde jede Änderung daran zu einem
Release-Reigen — Ebene anheben, veröffentlichen, den Bereich jedes Providers
erweitern, veröffentlichen — ohne ein einziges Gate, das den Hook gegen einen
Konsumenten laufen lässt. Die Entwicklungs-Website konnte keinen Provider
ausprobieren, ohne von einer veröffentlichten Version abzuhängen.

Das Repository war zudem auf genau ein Paket zugeschnitten: Seine Wurzel **war**
die Ebene, und dreißig Build-Module lagen flach neben der Meta-Konfiguration,
von ihr nur durch eine `files`-Allowlist getrennt.

## Entscheidung

**Ein Repository, ein pnpm-Workspace, gesteuert von Turborepo.**

- `packages/duxt` ist `@kirchdev/duxt`. Seine Build-Module ziehen aus der
  flachen Wurzel in Themenordner unter `build/` — `sources/`, `sections/`,
  `bruno/`, `openapi/`, `search/`, `content/`, `og-image/`, `git/`, `config/`,
  `cli/` —, und die `files`-Allowlist schrumpft auf Verzeichnisse. Die
  `exports`-Map behält jeden Subpfad-Namen.
- `apps/www` ist die Website, die die Ebene entwickelt, samt der Prüfungen, die
  ihren Build lesen.
- Die Wurzel ist kein Paket. Sie behält Workspace- und Meta-Konfiguration sowie
  `docs/`, das `apps/www` veröffentlicht.
- Provider-Pakete kommen mit #74 und #75 als `packages/duxt-typesense` und
  `packages/duxt-meilisearch` neben die Ebene.

**Jedes veröffentlichte Paket ist eine eigene Release-Einheit.** release-please
läuft im Manifest-Modus mit einem Eintrag pro Paket, jeweils mit eigener Version
und eigenem Changelog, und ein Release veröffentlicht nur die Pakete, die es
angehoben hat. Eine gemeinsame Version wurde verworfen, weil sie unveränderte
Pakete unter neuer Nummer erneut veröffentlicht.

**Jedes Paket taggt `<name>@vX.Y.Z`, die Ebene eingeschlossen** —
`include-component-in-tag` mit `tag-separator: "@"`, sodass `duxt@v0.5.0` neben
`duxt-typesense@v0.1.0` steht. Die Version selbst bleibt in `package.json` und
auf npm eine bloße Zahl. Die einfachen Tags `v0.1.0`…`v0.4.0` bleiben, und
`last-release-sha` zeigt einmalig auf den Release-Commit von `v0.4.0`, damit
release-please den vorigen Release der Ebene trotz des neuen Musters findet.

**Der Changelog der Ebene bleibt an der Repository-Wurzel**, als
`changelog-path: "/CHANGELOG.md"`. Die Website veröffentlicht den Changelog jeder
Version, die sie ausliefert, gelesen aus dem Checkout dieser Version, und jeder
bestehende Tag hat die Datei dort. Ein Umzug ins Paket hätte jede frühere
Ausgabe ohne ihre Release-Seiten gelassen. Der Changelog eines Providers liegt in
dessen eigenem Verzeichnis; er hat keine Historie zu bewahren.

**Provider hängen als Peer von `@kirchdev/duxt` mit weitem Bereich ab,
`>=0.4.0 <1`**, die Untergrenze dort, wo der Provider zuerst etwas braucht — nie
`^0.x`, womit jeder Provider bei jedem Minor der Ebene releasen müsste. Das Gate
des Monorepos beweist die Kompatibilität, und die Untergrenze steigt nur, wenn
sich der Hook-Vertrag inkompatibel ändert.

## Konsequenzen

Die in #74 und #75 festgehaltene Entscheidung für eigene Repositories ist
abgelöst; diese Issues bauen ihre Provider-Pakete stattdessen hier.

Eine Änderung am Hook-Vertrag und an seinen Konsumenten landet nun in einem Pull
Request hinter einem Gate, und die Entwicklungs-Website kann einen Provider als
Workspace-Abhängigkeit nutzen.

Pfade in den früheren Einträgen beschreiben die Struktur ihrer Zeit. Sie werden
nicht umgeschrieben, denn diese Einträge werden nur ergänzt.
