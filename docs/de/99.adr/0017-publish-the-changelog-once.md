---
title: Den Changelog einmal veröffentlichen
description: Ein Changelog wird einmal aus der Standardversion gebaut und ohne Version ausgeliefert; die Kopien pro Version leiten weiter.
status: accepted
date: 2026-12-04
navigation: false
---

# ADR-0017 — Den Changelog einmal veröffentlichen

## Kontext

Seit September 2026 wurde eine Changelog-Sektion pro Dokumentationsversion veröffentlicht: Jede Version las ihre eigene `CHANGELOG.md` und lieferte sie innerhalb dieser Version aus, sodass `/v2.x/releases` neben `/v2.x/guides` lag, und jede Version musste die Datei mitbringen. Ziel war, dass ein Leser, der die Version wechselt, im Changelog bleibt. In der Praxis trug die Liste der Releases eine eigene Versionsauswahl, die auf der Seite, die die Liste der Versionen ist, fragt: „Welche Version der Releases?“ (#220).

## Entscheidung

Wir bauen eine Changelog-Sektion einmal, aus der `CHANGELOG.md` der Standardversion, und liefern sie unter einer URL ohne Version aus. Der Typ `changelog` ist wieder `global`. Die URLs der Kopien pro Version antworten mit einem 301: eine Release-Seite auf dasselbe Release, alles, wofür der Changelog keine Seite hat, auf seine Übersicht, in der Sprache des Lesers. Kein Konfigurationsschlüssel holt die Kopien zurück.

## Konsequenzen

Ein Changelog wächst nur, die Datei der Standardversion enthält also schon jedes Release, das eine ältere Kopie hatte; nichts, was ein Leser vorher öffnen konnte, geht verloren. Die Versionsauswahl verschwindet aus dem Changelog über die Regel, die sie schon dort ausblendet, wo es eine einzige Version gibt. Eine Version außer der Standardversion braucht keine `CHANGELOG.md` mehr. Ein Leser auf einer älteren Version, der den Changelog öffnet, verlässt den URL-Raum dieser Version, und der Umschalter hält ihn beim Versionswechsel nicht mehr im Changelog. Die Seiten pro Version wegzunehmen ist ein Breaking Change für Sites, die auf sie verlinkt haben, abgemildert durch die Weiterleitungen.

## Erwogene Alternativen

**Die Auswahl nur auf Changelog-Sektionen ausblenden.** Das behält jede Kopie pro Version und ihre Pflicht im Build und fügt der Seitenleiste und dem mobilen Sheet einen Sonderfall für einen einzigen Sektionstyp hinzu.

**Eine Option pro Sektion, um die Auswahl abzuschalten.** Neue öffentliche Konfiguration für ein Problem, das nur der Changelog hat, und die danach nie wieder entfernt werden könnte.
