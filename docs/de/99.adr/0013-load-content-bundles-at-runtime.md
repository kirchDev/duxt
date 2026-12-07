---
title: Content-Bundles zur Laufzeit laden
description: Den reinen Neubau als Standard für ausdrücklich aktivierte Node- und SQLite-Deployments eingrenzen, gestützt auf den Vergleich eines Content-Packs mit einem vollständigen Build.
status: accepted
date: 2026-11-04
navigation: false
---

Löst teilweise ab:
[ADR-0006](/adr/0006-rebuild-on-a-schedule-rather-than-refresh-at-runtime). Neu
bauen bleibt der Standard; ein Node-Server mit SQLite darf auf Wunsch
Content-Bundles zur Laufzeit laden.

## Kontext

Ein Wiki kann sein Markdown häufiger ändern als seinen Anwendungscode. Ein neues
Image für jede Änderung bindet Inhalte an die Release-Pipeline; ein Pod ohne
Netzwerkausgang kann die Quellen nicht selbst abrufen.
[ADR-0006](/adr/0006-rebuild-on-a-schedule-rather-than-refresh-at-runtime)
entschied sich für unveränderliche Deployments, einen sinnvollen Standard für
statische Sites und Workers.

Für die Ausnahme musste nachgewiesen werden, dass Inhalte ohne Kompilierung der
Anwendung gepackt werden können. Der Spike vom 2026-11-04 nutzte `apps/www` bei
`725534546886f06220f62a99525070ee63978a50`, Node 26.11.1, Nuxt 4.6.2 und
Content 3.16.2: 96 Collections, 9.603 Dateien und 95 öffentliche Collection-Dumps.

| Messung | Nur Content packen | Vollständiger `nuxt build` |
| :--- | ---: | ---: |
| Laufzeit | 110.36 s | 278.54 s |
| Anteil am vollständigen Build | 39.62% | 100% |
| Collection-Dumps | 95 | 95 |

Siehe [die Messung](https://github.com/kirchDev/duxt/blob/dev/apps/www/scripts/content-pack-spike.md).

## Entscheidung

Content-Bundles werden als ausdrücklich aktivierte Option für Node-Deployments
mit SQLite zugelassen. Das grenzt ADR-0006 nur für dieses Deployment ein;
Neubauten bleiben der Standard und der Weg für Workers und statische Ausgabe.
Der Spike erfüllte beide vereinbarten Kriterien: byte-identische Dumps und
Prüfsummen sowie höchstens die halbe Build-Laufzeit.

Ein Bundle darf Inhalte, Weiterleitungen und Dokumentationsmedien ändern.
Schemaänderungen, neue Quellen oder Versionen und neuer MDC-Komponentencode
brauchen weiterhin ein Image. Kompatibilität und Hashes werden geprüft, bevor
alle Collections in einer SQLite-Transaktion importiert und passende
Content-Prüfsummen veröffentlicht werden. Eine Ablehnung lässt die aktiven
Inhalte bestehen.

Der Transport gehört dem Betreiber: ein Verzeichnis mit atomar ersetztem
`current`-Zeiger. Die Ebene braucht weder Storage-Client noch Zugangsdaten oder
Netzwerkausgang. Der Packer stammt aus dem Commit der Anwendung, mit einem
getesteten zweiten Docker-Target und einer vor Veröffentlichung geprüften
erwarteten Kompatibilitätsprüfsumme. Vorhandene MDC-Komponenten sind im
Bundle-Modus global; Inhalte dürfen eine Teilmenge davon nutzen. Replikate
wechseln unabhängig; eine Abweichung bis zum Poll-Intervall plus Importdauer ist
akzeptiert.

## Konsequenzen

Inhalts- und Anwendungs-Releases werden in diesem Rahmen unabhängig, zum Preis
von Kompatibilitätsprüfung und atomarer Aktivierung. Content-Dumpformat,
Dump-Route und veränderlicher Prüfsummenexport brauchen Vertragstests. Der kalte
Pack verbrachte weiterhin die meiste Zeit mit Parsen; die Messung belegt den
Gewinn für diesen Baum, nicht für jeden Nutzer oder Cache-Zustand. Replikatversatz
und ein Browser, der bis zum vollständigen Neuladen seinen Inhalt behält, sind
akzeptierte Kosten.

## Erwogene Alternativen

**Ein Image für jeden Content-Push neu bauen.** Bleibt der Standard; die gemessene
reine Content-Stufe rechtfertigte eine Ausnahme für das auslösende Wiki.

**ADR-0006 überall ersetzen.** Abgelehnt: statische Sites und Workers behalten
ihr unveränderliches Build-Modell.

**Content verzögert wiederherstellen lassen oder Storage aus der Ebene abrufen.**
Wiederherstellung pro Collection kann nicht alle Collections atomar wechseln.
Ein Storage-Client würde Zugangsdaten und Netzwerkausgang in die Anwendung
bringen, statt den Transport beim Betreiber zu lassen.
