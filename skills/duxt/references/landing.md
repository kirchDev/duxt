# Landing pages

This reference describes `duxt@v0.26.0`. Inspect the exact target release's home route, deployment settings and site overrides. Root Markdown landing authoring described here applies to 0.26.0. Use the release-specific route and component contracts for other targets.

## Find what serves the active home page

1. Resolve the host, app and locale for the requested home page. In a split deployment, `duxt.deployment: 'docs'` routes the documentation root through the docs layout. A `deployment: 'landing'` app can serve the marketing home separately and treats an otherwise eligible root Markdown page as landing content even without `layout: landing`. Keep the site's division of routes and its docs links.
2. Where the app serves a landing route, a consumer `app/pages/index.vue` can own `/` and its localized routes. Read the override to see whether it uses configured sections or supplies its own. Edit the existing Vue template or the inputs it actually reads, preserving its slots, SEO and localization.
3. Without a Vue override, Duxt checks the root Markdown page in the unprefixed, non-generated source, using locale fallback among eligible pages. With the normal combined deployment, the root page needs `layout: landing`. Its location follows the source root, commonly `docs/index.md`. Ordinary docs indexes, prefixed source indexes and partials are ineligible in that deployment. Drafts remain development-only under the default rules.
4. When no eligible page is found, the built-in configured landing reads `duxt.landing` in the site app config. Change the field used by the visible section, such as `headline`, `description` or `actions`, preserving the site title, existing action destinations, localization and other sections.

## Edit the existing landing model

Change a model only as part of an explicit migration. On a Markdown landing page, `title` and `description` supply page metadata, and `seo.title` or `seo.description` can override them. The visible headline comes from the component that renders it. `::landing-hero` takes `headline`, `description` and `actions` among its props. Each action can have `label`, `to`, `icon`, `external` and `variant`. The Markdown route supplies the landing shell. In Vue use the target's actual components, such as `DuxtLandingShell` and `DuxtLandingHero`, and keep metadata resolved by the override.

After an edit, preview the actual home route of the target app, including any affected locale. Inspect the requested visible element, metadata where relevant, and preserved navigation and calls to action. See the [worked landing edit](../examples/landing-edit.md).
