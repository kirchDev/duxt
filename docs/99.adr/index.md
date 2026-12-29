---
title: Decisions
description: Every architecture decision recorded for duxt, and why it was made.
icon: lucide:gavel
redirectFrom:
  - /adr/decision-log
---

A decision earns an ADR when it constrains work that comes later and its
reasoning would otherwise be lost: a choice between real alternatives, a
convention every part of the project has to follow, a trade-off that looks like a
mistake until the reason is known. Records are append-only — a reversed decision
is written as a new ADR that supersedes the old one, never as an edit to it.

| ADR                                                              | Decision                                          | Status   | Date       |
| :--------------------------------------------------------------- | :------------------------------------------------ | :------- | :--------- |
| [ADR-0001](/adr/0001-build-duxt-as-a-layer-carrying-a-module)     | Build duxt as a layer carrying a module           | accepted | 2026-09-06 |
| [ADR-0002](/adr/0002-generate-the-collections-from-one-source-list) | Generate the collections from one source list   | accepted | 2026-09-06 |
| [ADR-0003](/adr/0003-decide-the-url-prefixes-at-build-time)       | Decide the URL prefixes at build time            | accepted | 2026-09-06 |
| [ADR-0004](/adr/0004-render-markdown-components-with-mdc)         | Render Markdown components with MDC              | accepted | 2026-09-06 |
| [ADR-0005](/adr/0005-ship-the-layer-without-owner-specific-links) | Ship the layer without owner-specific links      | accepted | 2026-09-06 |
| [ADR-0006](/adr/0006-rebuild-on-a-schedule-rather-than-refresh-at-runtime) | Rebuild on a schedule rather than refresh at runtime | accepted | 2026-09-06 |
| [ADR-0007](/adr/0007-serve-translations-as-collections-of-their-own) | Serve translations as collections of their own | accepted | 2026-09-06 |
| [ADR-0008](/adr/0008-build-the-theme-on-owned-shadcn-vue-components) | Build the theme on owned shadcn-vue components | accepted | 2026-09-08 |
| [ADR-0009](/adr/0009-take-the-seo-stack-from-the-nuxt-seo-bundle) | Take the SEO stack from the Nuxt SEO bundle | accepted | 2026-09-08 |
| [ADR-0010](/adr/0010-keep-contents-per-collection-search-as-the-default) | Keep Content's per-collection search as the default | accepted | 2026-09-12 |
| [ADR-0011](/adr/0011-host-the-provider-layers-in-a-turborepo-monorepo) | Host the provider layers in a Turborepo monorepo | accepted | 2026-09-15 |
| [ADR-0012](/adr/0012-load-the-nuxt-seo-modules-by-name) | Load the Nuxt SEO modules by name | accepted | 2026-10-29 |
| [ADR-0013](/adr/0013-load-content-bundles-at-runtime) | Load content bundles at runtime | accepted | 2026-11-04 |
| [ADR-0014](/adr/0014-load-integration-contributions-only-at-build-time) | Load integration contributions only at build time | accepted | 2026-11-07 |
| [ADR-0015](/adr/0015-group-alternative-sources-as-editions) | Group alternative sources as editions | accepted | 2026-12-03 |
| [ADR-0016](/adr/0016-draw-the-core-boundary-at-what-every-site-has) | Draw the core boundary at what every site has | accepted | 2026-12-02 |
| [ADR-0017](/adr/0017-publish-the-changelog-once) | Publish the changelog once | accepted | 2026-12-04 |
| [ADR-0018](/adr/0018-release-the-packages-on-one-version-line) | Release the packages on one version line | accepted | 2026-12-07 |
| [ADR-0020](/adr/0020-translate-the-docs-once-per-release) | Translate the docs once per release | accepted | 2026-12-29 |
