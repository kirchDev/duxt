# Site configuration

This reference describes `duxt@v0.26.0`. Change site-wide configuration when requested and in the project that owns the active deployment. Find the effective configuration, including consumer and layer overrides, before touching it. A docs-only source can carry content and its own frontmatter, while the consuming site owns deployment settings.

Core site and theme options live under `duxt` in `app/app.config.ts` in a standard Nuxt layout. Check the target's `DuxtConfig`, defaults and actual app directory. Source setup and some other settings are resolved during the build. Use `nuxt.config.ts` for Nuxt settings such as the site's i18n default locale and base URL. Verify companion options against their resolved versions and extended layers.

- `duxt.title`, `logo`, `organization` and `ogImage` control site identity. `duxt.navigation`, `sections` and `sidebar` cover different navigation surfaces. Verify the actual link shape and resolved destinations before editing entries.
- When the target accepts localized text, keep the site's literal, locale record or registered i18n key convention. Preserve the owner's translations and links. Review any affected pre-existing locale values explicitly.
- Nuxt first concatenates arrays from the consumer and extended layers' `app.config` files. Duxt then uses each resulting array in place of its built-in default array. Copying a resolved menu into the consumer's config repeats inherited entries.
- Trace a navigation entry to the app config that supplies it. Edit it there when that layer is in scope, preserving unaffected entries and their order. If the supplying layer is outside the edit's scope, report where the change belongs. Check the rendered menu for duplicates.
- Source paths, refs, URL prefixes, default locales and deployment modes affect routes. Check their build-time effects before changing an authorized setting. For translated pages, align `duxt.sourceOptions.defaultLocale` with `i18n.defaultLocale`; use `duxt.locales` to select the interface languages shipped by the layer.
- Site page controls act as defaults for per-page frontmatter. For home-specific configuration, see [Landing pages](landing.md).

Use the site's preview or build to check the affected routes, menus, metadata or locales. Build-time settings need a rebuild. A translated label should resolve to readable text in each affected locale.
