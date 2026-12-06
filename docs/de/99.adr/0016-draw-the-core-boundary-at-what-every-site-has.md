---
title: Die Kerngrenze bei dem ziehen, was jede Site hat
description: Ein Feature verlässt den Kern wegen eigener Abhängigkeiten oder eines Formats, das nur manche Sites lesen, nie wegen seiner Größe.
status: accepted
date: 2026-12-02
navigation: false
---

# ADR-0016 — Die Kerngrenze bei dem ziehen, was jede Site hat

## Kontext

Mehrere Sektionstypen und Anbieter hatten `@kirchdev/duxt` für eigene Pakete verlassen, und jede Auslagerung wurde von vorn begründet. Das Changelog warf die Frage erneut auf (#158). Es ist umfangreich, bringt aber keine eigene Abhängigkeit mit und stützt sich auf Teile des Kerns, die jede versionierte Site nutzt: Git-Mitwirkende, Komponenten-Tags, den Versionswechsler, das Lebenszyklus-Banner und den Feed. Ohne festgehaltene Regel hätte jeder neue Sektionstyp denselben Streit neu eröffnet, und die Größe allein legte immer wieder Auslagerungen nahe, die mehr Nahtstellen gekostet hätten, als sie sparten.

## Entscheidung

Wir behalten ein Feature im Kern, wenn es auf dem aufbaut, was jede Dokumentations-Site hat: Markdown, Git und Versionen. Ein Feature verlässt den Kern, wenn es Abhängigkeiten mitbringt, die der Kern sonst nicht trüge, oder wenn es ein Fremdformat oder einen Fremddienst liest, den nur manche Sites nutzen. Die Zeilenzahl ist kein Kriterium.

Ein Feature geht über die Nahtstellen, die es schon gibt: die Build-Beiträge, `sectionTypes` und den Such-Hook. Wir öffnen keine neue öffentliche Nahtstelle nur, damit sich etwas auslagern lässt.

Eine Abhängigkeit, die bei Bedarf geladen und direkt von Markdown-Inhalten genutzt wird, wie Mermaid, zählt nicht gegen den Kern.

Zum Zeitpunkt der Entscheidung behielt die Regel das Changelog, die RSS-Route, Versionen, Suche, `llms.txt` und MCP im Kern. Die RSS-Route bedient jede Sektion, die der Feed nennt, nicht nur ein Changelog. MCP bringt ein eigenes Toolkit mit, und die Regel liest diese Abhängigkeit danach, was sie bedient: die eigenen Seiten jeder Site, für jeden Agenten – eine Fähigkeit, die jede Site hat, kein Format, das nur manche lesen. Die Adapter für OpenAPI, Bruno und Terraform/OpenTofu schickte sie hinaus (#129), wohin die Suchanbieter und das Wiki schon gegangen waren.

## Konsequenzen

Die Frage hat eine Antwort, die ein Reviewer an den Abhängigkeiten und Eingaben eines Features prüfen kann statt an seiner Größe. Der Kern trägt Code, den eine Site ohne etwa ein Changelog nie nutzt; die Beitragsnaht hält ihn dort nur davon ab, Seiten zu erzeugen. Ein Feature, das die Regel verschieben würde, für das aber keine bestehende Nahtstelle reicht, bleibt im Kern, bis sich eine Nahtstelle aus eigenem Grund lohnt; eine Auslagerung kann so auf fremde Entwurfsarbeit warten.

## Erwogene Alternativen

**Das Changelog in ein eigenes Paket auslagern.** Das verkleinerte den Kern, verlangte aber neue Nahtstellen in Versionierung, Git-Metadaten und Feed, für ein Paket ohne eigene Abhängigkeiten.

**Nur die RSS-Route auslagern**, das einzige immer registrierte Teil. Das unterlag, weil der Feed jede benannte Sektion bedient, nicht nur das Changelog.
