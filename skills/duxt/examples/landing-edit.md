# Edit a Markdown landing page

## Request and starting context

Change the visible home-page headline to `Plan your next harbour visit`. Keep the existing browser title, summary and guide link. The combined landing and docs app's lockfile resolves `@kirchdev/duxt` to `0.26.0`. There is no consumer `app/pages/index.vue`. The app serves the default unprefixed `docs/` source, and its English home page is `docs/index.md` with `layout: landing`. Its existing `::landing-hero` headline is `Harbour handbook`. A site-wide `duxt.landing` config is present and the visible headline comes from the Markdown hero.

## Resulting file

Change the `headline` prop on the existing hero.

```mdc [docs/index.md]
---
layout: landing
title: Harbour Docs
description: Arrival and departure guides for visiting crews.
---

::landing-hero
---
headline: Plan your next harbour visit
description: Arrival and departure guides for visiting crews.
actions:
  - label: Read the arrival guide
    to: /guides/arrival
---
::
```

## Verify at the target

1. Compare the installed target with `duxt@v0.26.0`. The release's `app/pages/index.vue` selects eligible Markdown before the configured landing, and the core MDC wrapper `app/components/content/LandingHero.vue` exposes the `headline` prop from `DuxtLandingHero.vue`. The release documents Markdown frontmatter as the source for page metadata in this mode.
2. Preview the consuming app in English and open `/`. Expect `Plan your next harbour visit` as the visible H1, with the browser title still based on `Harbour Docs` and the existing description still present.
3. Follow `Read the arrival guide` and check that it still opens `/guides/arrival`. Where this site also serves localized home routes, confirm their established copy or fallback behavior is preserved.
