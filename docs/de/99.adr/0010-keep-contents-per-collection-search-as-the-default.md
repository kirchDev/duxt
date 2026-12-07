---
title: Die Suche pro Collection von Content als Standard behalten
description: Ein einziger Index über alle Quellen wurde gegen Contents Suche mit einem Index pro Collection gemessen und ist nicht der Standard der Ebene; der Build-Hook macht ihn stattdessen zu einer Provider-Ebene.
status: accepted
date: 2026-09-12
navigation: false
---

## Kontext

Die Suche ist ein Index pro Collection. `useDuxtSearch()` ruft Contents
`useSearchCollection()` einmal je aktiver Quelle auf, lädt damit deren
`sql_dump.txt` herunter und baut im Browser über WASM-SQLite einen
FTS5-Index. Aus dieser einen Form folgen drei Beschwerden:

- **Die Nutzlast wächst mit dem Modell.** Ein Dump je aktiver Collection, und
  Collections vervielfachen sich als Quellen × Versionen × Sprachen.
  Mehrquellenbetrieb ist duxts Versprechen, und die Suche bezahlt ihn linear.
- **Quellen lassen sich nicht gegeneinander bewerten.** Jede Datenbank
  bewertet in sich selbst, deshalb mischt `interleave()` die Listen je Quelle
  im Reihum-Verfahren — die Position ist das Einzige, was vergleichbar ist.
- **Keine Tippfehlertoleranz im Hauptpfad.** FTS5 trifft Terme und Präfixe,
  niemals Beinahetreffer, weshalb `useFuzzySearch()` einen zweiten Index über
  dieselben Abschnitte führt und bei jedem Fehlschlag lädt.

[Pagefind](https://pagefind.app/) beantwortet im Prinzip alle drei: ein
gestückelter Index, von dem ein Browser nur einen Ausschnitt holt, eine
gemeinsame Rangliste mit Filtern und — als Standard von Starlight — die Antwort
des nächstliegenden Vergleichsprojekts. Seine Node-API nimmt Records statt
gebautem HTML, also verarbeitet `addCustomRecord` direkt
`duxt:search:records`, und die Ebene muss den Seiten, die sie erweitern, nie
eine Rendering-Strategie vorschreiben.

Es wurde gemessen statt diskutiert, über den echten Inhalt von `www/`: 33
Collections, 2.918 Seiten, **11.937 Records** in fünf Sprachen und vier
Versionen. `scripts/search-index-bench.ts` hat die Zahlen unten berechnet, und
`tests/search-index-bench.test.ts` hält die Regel fest, nach der sie gelesen
wurden.

Siehe [die Messung](https://github.com/kirchDev/duxt/blob/dev/apps/www/scripts/search-index-bench.md).

## Entscheidung

**Contents Suche pro Collection bleibt der Standard der Ebene.** Pagefind wird
nicht als das übernommen, was duxt ausliefert.

Von den drei Problemen löst ein einziger Index eines ganz, eines nur innerhalb
einer Sprache, und eines verschlimmert er — während er ein Wachstumsgesetz für
die Dateizahl mitbringt, das mit der Plattform kollidiert, auf die die eigene
Seite der Ebene deployt. Einen Standard ändert man für einen klaren Gewinn,
nicht für einen Tausch, und zwei von drei ist eine andere Form, keine bessere.

**Pagefind bleibt verfügbar — als Ebene, nicht als Standard.**
`duxt:search:records` wurde genau dafür geöffnet, und die Messung bestätigte,
dass der Vertrag keine Anpassung braucht: `url`, `title`, `content`, `source`,
`version` und `locale` bilden Feld für Feld auf `addCustomRecord` ab, und die
entstehenden Filter sind die Quellidentitäten und Versionsbezeichnungen, die
duxt ohnehin berechnet. Wer einen einzigen Index will, schreibt
`extends: ['@kirchdev/duxt', 'duxt-pagefind']` und bezahlt die Dateizahl
wissentlich.

**Die Regel überlebt den Kandidaten.** `searchIndexVerdict` in
`scripts/search-index-bench.ts` nennt die sechs Bedingungen, die ein Ersatz
erfüllen muss — spürbar kleinere Nutzlast, Quellen gemeinsam bewertet,
Tippfehlertoleranz erhalten, ausschließlich zur Bauzeit, Binaries für alles, was
`engines` zusagt, Ausgabe innerhalb der Dateigrenze des Deployments — und gibt
zurück, welche ein Kandidat verfehlt. Das „Nein“ dieses ADR ist ein Wert, den
diese Funktion liefert.

## Konsequenzen

Leser behalten eine Suche, die mehr herunterlädt und danach offline antwortet,
und behalten die Tippfehlertoleranz, die Fuse liefert. Die Beschwerde über die
Nutzlast bleibt ungelöst: wer viele Quellen einbindet, bezahlt weiterhin je
aktiver Collection, und das ist der stärkste Grund, die Sache erneut
aufzunehmen.

Ein erneuter Anlauf ist billig, und die Bedingungen stehen geschrieben. Bekäme
Pagefind unscharfe Suche oder schriebe es Fragmente in weniger Dateien, kippten
zwei Bedingungen; ein Kandidat, der alle Sprachen in einen durchsuchbaren Raum
indiziert, kippte eine dritte. Lasst den Benchmark erneut laufen, statt den Fall
erneut zu verhandeln — und schreibt ein neues ADR, das dieses ablöst, denn diese
Aufzeichnungen werden nur angehängt.

Nichts hiervon schränkt einen externen Dienst ein. Meilisearch und Typesense
beantworten alle drei Beschwerden und waren nie Kandidaten für einen *Standard*,
weil ein Standard niemandem abverlangen darf, einen Dienst zu betreiben oder zu
kaufen; sie verarbeiten denselben Hook.
