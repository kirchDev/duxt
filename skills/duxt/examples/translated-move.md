# Move a translated page

## Request and starting context

Change the setup page's address from `/guides/setup` to `/guides/first-run`. The consuming site resolves `@kirchdev/duxt` to `0.26.0`. It has one unprefixed `docs/` source with `en-GB` as the default locale, a `de-DE` translation folder under `docs/`, and `prefix_except_default` routing. Both pages are ranked in the existing Guides group and already carry `/guides/quick-setup` as an older redirect. The two troubleshooting pages link to the setup page's existing localized headings. No destination file or route is occupied.

## Resulting files

Move `docs/1.guides/2.setup.md` to `docs/1.guides/2.first-run.md` and `docs/de-DE/1.guides/2.setup.md` to `docs/de-DE/1.guides/2.first-run.md`. Keep the numeric position, existing folder metadata and all page copy. Append `/guides/setup` to both pages' existing redirect lists.

```md [docs/1.guides/2.first-run.md]
---
title: Set up the service
description: Connect the service to your workspace.
navigation:
  title: Setup
navigationRank: 20
redirectFrom:
  - /guides/quick-setup
  - /guides/setup
---

## Requirements

Use an account that belongs to the workspace.
```

```md [docs/de-DE/1.guides/2.first-run.md]
---
title: Dienst einrichten
description: Verbinde den Dienst mit deinem Arbeitsbereich.
navigation:
  title: Einrichtung
navigationRank: 20
redirectFrom:
  - /guides/quick-setup
  - /guides/setup
---

## Voraussetzungen

Verwende ein Konto, das zum Arbeitsbereich gehört.
```

Update the destinations in both linking files and keep their existing link labels.

```md [docs/1.guides/3.troubleshooting.md]
Check the [setup requirements](/guides/first-run#requirements).
```

```md [docs/de-DE/1.guides/3.troubleshooting.md]
Prüfe die [Voraussetzungen für die Einrichtung](/guides/first-run#voraussetzungen).
```

## Verify at the target

1. Check the `duxt@v0.26.0` release's page and language guidance against the site's source and locale settings. The files have the same logical `/guides/first-run` path in their separate collections. The locale belongs to the rendered URL and is left out of `redirectFrom`.
2. Build and use the site's serving or preview command. Open `/guides/first-run` and `/de-DE/guides/first-run`. Switch languages and confirm both versions stay on the new page. Check that the ranked entry still comes before unranked siblings. The English sidebar uses the navigation label `Setup`. The German sidebar uses the translated page title `Dienst einrichten`. Check that the troubleshooting links reach the correct heading in each locale.
3. Request `/guides/setup` and `/guides/quick-setup`, then the same paths under `/de-DE`. Expect each old path to redirect to the new route in the same locale. Confirm that the built site serves each destination.
