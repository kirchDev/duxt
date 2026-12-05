---
title: Dokumentation
description: Eine Nuxt-Ebene, die den docs-Ordner eines Repositories in eine versionierte Dokumentationsseite über mehrere Repositories verwandelt.
icon: lucide:book-open-text
navigation: false
---

Alles, was duxt tut, in vier Teilen. Beginne links, wenn du neu bist, oder wähle
den Teil, wegen dem du gekommen bist.

## Loslegen

::page-cards{path="/getting-started"}
::

## Konzepte

Die Einstiegsseiten bringen dich von nichts zu einer laufenden Seite. Diese hier
erklären, was die Teile sind, wo die Nahtstellen liegen und warum jedes Stück so
gebaut ist, wie es ist.

::page-cards{path="/concepts"}
::

## Anleitungen

Jede Seite hier erledigt eine Aufgabe und endet mit einer Checkliste. Das Modell
dahinter steht in den [Konzepten](/concepts/layers); jeder Schlüssel, den sie setzen,
steht in der [Referenz](/reference/configuration).

::page-cards{path="/guides"}
::

## Referenz

Was ein Konsument schreiben, aufrufen oder überschreiben kann. **Ein hier
dokumentierter Name ist Teil der öffentlichen Oberfläche**: ihn umzubenennen ist
eine brechende Änderung der Ebene — und genau das macht diese Seiten zu etwas,
worauf man sich verlassen kann.

::page-cards{path="/reference"}
::

### Composables

Auto-importiert, wie jedes Composable in einer Nuxt-Ebene — keine Import-Zeile.

Jede Seite nennt die Signatur, was zurückkommt, und die eine Sache daran, die
sich nicht schon aus dem Rückgabetyp ergibt.

#### Konfiguration und Inhalt

Fang in einer ersetzten Komponente hier an: Diese fünf beantworten „was sagt
diese Site“ und „wovon ist diese Seite ein Teil“.

#### Pfade und Versionen

Ein Dokumentationspfad und eine URL sind nicht dieselbe Zeichenkette: Die URL
trägt die Locale, das Repository und die Version. Diese vier sind die
Nahtstelle zwischen ihnen.

#### Leseerlebnis

Alles, was dafür sorgt, dass sich die Website wie ein Ort verhält, an dem jemand
liest, und nicht wie eine Sammlung von Dokumenten.

### Komponenten — Seite

Die Herkunft, das Kopier-Bedienelement, der Feedback-Block und die Karte um
einen Codeblock.

### Endpunkte

Alles davon wird aus denselben Collections erzeugt, aus denen die Seiten rendern
— nichts davon kann also von dem abweichen, was veröffentlicht ist.

Alles, was ein Modell liest, und warum es zwei llms-Dateien gibt, steht in
[Maschinelle Leser](/concepts/machine-readers).

## Add-ons

Ein Add-on ist ein Nuxt-Layer, der neben duxt veröffentlicht wird und nicht in
duxt steckt. Eine Site, die eines nutzen will, trägt es neben `@kirchdev/duxt`
in `extends` ein; eine Site, die es nicht nutzt, trägt keine Zeile seines Codes
mit. Jede Seite hier richtet eines ein. Worauf sie aufbauen, steht unter
[Hooks](/reference/hooks).

::page-cards{path="/add-ons"}
::

Zwei Dinge fehlen hier bewusst. Wie man zu duxt selbst beiträgt, steht in
[`CONTRIBUTING.md`](https://github.com/kirchDev/duxt/blob/main/CONTRIBUTING.md),
und die Entscheidungen hinter der Ebene sind in den
[Architekturentscheidungen](/adr/decision-log) festgehalten.

Worauf die Ebene aufbaut und wonach sie gebaut wurde, steht in den
[Danksagungen](/credits).
