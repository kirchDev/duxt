---
name: duxt
description: Author an existing Duxt documentation site or its content source. Use for Markdown pages, MDC components, navigation, links, translations, redirects, site configuration, and landing pages.
---

# Duxt authoring

Work in the existing site or its authorized content source. Preserve existing content, editorial conventions, visibility, and owner choices. Use the site's existing authoring and verification workflow. Scaffolding, publishing, and dependency upgrades are outside this skill's scope.

## Resolve the target

Identify the consuming site and deployment, the page's source root and locale, and the site's exact resolved `@kirchdev/duxt` version. Corroborate the owner's target with the consuming site's resolved dependencies (the applicable lockfile import or installed package) or its exact release sources. Verify the version and effective registration of any companion layer needed for the edit. The documentation source's ref describes the product being documented. The consuming site's release determines how that content is rendered.

Each bundled reference names the Duxt version its sources declare. Use the published reference set from the matching Duxt release tag. A copy from a development commit is an unpublished snapshot. For a different target, check its matching public documentation. Use that version’s skill references when available, or verify each affected fact against its exact release sources and public schemas. Use installed sources or obtain the matching release separately. When that evidence is unavailable, ask for it before the dependent edit. Preserve the target’s dependency pins.

In a docs-only repository, work directly in the authorized source tree. Use the known source, path and locale, and continue edits that are independent of missing site details. Ask for the consuming site's exact target or the relevant configuration when a decision depends on it. Name the rendering or deployment checks that require the external site. Leave site configuration to the repository that owns it.

## Open the relevant reference

| Task | Reference | Worked example |
| --- | --- | --- |
| Add or edit a page, including its frontmatter or visibility | [Pages and frontmatter](references/pages.md) | [Add a page with one H1](examples/new-page.md) |
| Choose or edit an MDC component | [Markdown components](references/components.md) | [Add a page with one H1](examples/new-page.md) |
| Reorder or move pages, edit links or redirects, or keep translations aligned | [Navigation, links and translations](references/navigation.md) | [Move a translated page](examples/translated-move.md) |
| Edit site-wide configuration on request | [Site configuration](references/site-configuration.md) | |
| Edit what serves the home page on request | [Landing pages](references/landing.md) | [Edit a Markdown landing page](examples/landing-edit.md) |

## Apply and verify

Inspect pre-existing changes and re-read affected files before replacing or moving them. Reconcile compatible changes. Pause the affected work on a destination collision, unavailable counterpart that the edit would break, or unresolved conflict. Preserve unrelated edits, custom fields, draft status and visibility unless the request changes them.

Use the site's applicable checks and inspect the rendered routes, titles, links, language variants or configuration affected by the request. If a check fails or evidence is missing, stop the dependent work and report what changed, what remains, and which checks failed or were unavailable. Revert only your own clearly isolated edits when safe. Report success only for what you verified.
