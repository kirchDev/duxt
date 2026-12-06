---
title: Alternative Quellen als Editionen gruppieren
description: Bestehende Quellen als dieselbe Dokumentation in einer anderen Sprache oder einem anderen Stack markieren, eine Gruppe pro Site.
status: accepted
date: 2026-12-03
navigation: false
---

# ADR-0015 — Alternative Quellen als Editionen gruppieren

## Kontext

Ein Framework, das in mehreren Sprachen dokumentiert ist (PHP, Go, Rust), braucht eine Site, auf der jede Sprache ein eigener Baum mit eigenen Versionen und eigener Navigation ist und auf der ein Leser zur passenden Seite in einer anderen Sprache wechseln kann. duxt bedient mehrere Repositories und Versionen, aber nichts sagt, dass zwei Quellen dieselbe Dokumentation für einen anderen Stack sind. Ein Umschalter, Gegenstückseiten und eine nach Edition eingegrenzte Suche brauchen genau diese Angabe. „Sprache“ bedeutet in duxt bereits die Locale, und `flavor` ist an einer Quelle schon vergeben.

## Entscheidung

Wir gruppieren bestehende Quellen als Editionen unter einem Top-Level-Schlüssel `editions`. Eine Edition verweist auf eine Quelle über den `slug`, den diese bereits beansprucht; sie führt keine neue Art von Quelle und keinen neuen Hook ein. Eine Site hat eine Gruppe. Jede Edition wird unter einem eigenen Präfix ausgeliefert, auch die erste, damit keine Edition als die primäre erscheint. Der erste Eintrag ist die Hauptedition; eine URL ohne Editionspräfix leitet (301) auf denselben Pfad dort um. Der Build lehnt eine Edition ohne passende Quelle, eine doppelt aufgeführte Quelle und eine Editionsquelle ohne `slug` ab und hält die Edition jeder Collection im aufgelösten Manifest fest.

## Folgen

Beschriftung, Reihenfolge und Hauptedition stehen in einer Liste statt verteilt über Quelleinträge. Eine Site ohne Editionen baut und liefert genau wie bisher aus. Fügt eine bestehende Site Editionen hinzu, wandert ihr Hauptbaum unter ein Präfix; die Umleitung hält alte Links am Leben, zum Preis einer Route-Regel pro Seite. Eine zweite Achse, etwa Sprache × Plattform, bleibt außer Reichweite, bis ein Nutzer sie braucht, denn sie wäre ein Kreuzprodukt von Collections.
