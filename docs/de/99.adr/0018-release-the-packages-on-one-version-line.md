---
title: Die Pakete auf einer Versionslinie veröffentlichen
description: Die Layer und ihre Begleit-Layer teilen sich eine verknüpfte Versionslinie und einen Release-PR; nur geänderte Pakete werden veröffentlicht.
status: accepted
date: 2026-12-07
navigation: false
---

Löst teilweise ab:
[ADR-0011](/adr/0011-host-the-provider-layers-in-a-turborepo-monorepo). Das
Monorepo, sein Aufbau und die Komponenten-Tags bleiben; die Pakete teilen sich
eine Versionslinie, und release-me ersetzt release-please.

## Kontext

ADR-0011 machte jedes Paket zu einer eigenen Release-Einheit und lehnte eine
gemeinsame Version ab, weil sie unveränderte Pakete unter neuer Nummer erneut
veröffentlichen würde. Die Begleit-Layer werden im selben Gate gegen die Layer
gebaut und getestet, und jede trug eine Nummer, die nichts über die Layer
aussagte, mit der sie veröffentlicht wurde.

## Entscheidung

Wir veröffentlichen `@kirchdev/duxt` und die Begleit-Layer mit release-me als
eine verknüpfte Familie. Ein Release nimmt die höchste Version der Familie plus
den Sprung, und nur geänderte Pakete werden veröffentlicht. Alle laufen über
einen gemeinsamen Release-PR. Jedes Paket behält seinen eigenen Tag
`<name>@vX.Y.Z`.

## Konsequenzen

Gemeinsam veröffentlichte Pakete tragen dieselbe Nummer, eine Version sagt also,
welche von ihnen zu einem Release gehören. Ein unverändertes Paket wird nicht
erneut veröffentlicht, und genau das war der Einwand gegen eine gemeinsame
Version. Ein Paket überspringt deshalb Nummern, und eine Lücke in seinen
Releases bedeutet nichts.

Eine Begleit-Layer kann ohne die Layer erscheinen, die neueste Version der
Familie ist also nicht immer eine Version der Layer. Was das neueste Release
sucht, muss die Tags der ganzen Familie lesen.

Der Trusted Publisher jedes Pakets bei npm nennt die Datei des
Release-Workflows. Wer sie umbenennt, stoppt das Veröffentlichen, bis auch npm
geändert ist.

## Erwogene Alternativen

**Unabhängige Versionen**, wie in ADR-0011. Jede Nummer ist für ihr Paket genau,
und keine sagt, mit welchem Release der Layer sie erschien.

**Eine feste Version für alle Pakete.** Am einfachsten zu lesen, veröffentlicht
aber Pakete erneut, die niemand geändert hat.
