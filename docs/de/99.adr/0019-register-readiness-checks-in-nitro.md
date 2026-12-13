---
title: Readiness-Prüfungen in Nitro registrieren
description: Nuxt-Layer registrieren Laufzeitprüfungen über einen typisierten Nitro-Hook.
status: accepted
date: 2026-12-13
---

## Kontext

Meilisearch und Typesense verwalten als optionale Layer die Konfiguration ihrer Dienste. Der Betreiber entscheidet ausdrücklich, welche Dienste eine Readiness-Prüfung kontaktieren darf. Nur zur Laufzeit stehen Anfrage und Zeitlimit fest.

## Entscheidung

Nitro ruft `duxt:health:checks` einmal je Readiness-Anfrage auf. Meilisearch und Typesense registrieren bei aktivierter Option ihre Prüfungen. Die Build-Extension-Testumgebung registriert ebenfalls eine eigene Prüfung für `check:extensions`.

Der Kern führt die Funktionen aus, überwacht das Zeitlimit und fasst Status und Antwort zusammen. Jede Funktion erhält das H3-Ereignis und ein Abbruchsignal. Gründe stehen im Serverprotokoll.

## Folgen

Ein Fehler des Suchdienstes ergibt `warn`. Ein Fehler von Content ergibt `fail`. Die Liveness-Prüfung ist unabhängig von diesem Hook.
