# Pages and frontmatter

This reference describes `duxt@v0.26.0`. Confirm the target and its overrides before applying version-dependent details.

## Locate the page in its source

Find the source's configured `path`, ref and locale tree. The stock local source reads `docs/`, and imported sources can use a different directory or exclude different paths. Follow neighboring pages for filenames, editorial style and sidebar placement. For a route change, use [Navigation, links and translations](navigation.md).

An ordinary page is a `.md` file. Give a new page a `title` and `description` in YAML frontmatter. Duxt uses the title for the page's H1 and metadata, and the description for summaries. Begin the body with prose or `##`. A body-level `#` adds a second H1 on the ordinary docs layout. Missing title or description produces a build warning. Use [the worked example](../examples/new-page.md) for a complete page.

## Keep the existing schema and visibility

Nuxt Content stores declared collection fields. Verify new fields and their types in the actual collection schema (`pageSchema` in the core release plus site and integration additions). Preserve custom and unfamiliar fields when editing a page. Generated fields such as `lastUpdated`, `contributors` and `rawbody` come from the build.

- `navigation: false` hides the page from navigation. An object can supply navigation-specific `title`, `description` or `icon`.
- `search: false` limits discovery through Duxt search, MCP search and its `llms.txt` outputs. The page remains published at its URL.
- The default draft convention is `.draft.md`. Duxt includes such pages in development and excludes them from builds. Check `sources[].exclude.drafts` for a source override.
- The default `_partials/` directory holds reusable blocks excluded from the page collection. A source may override the exclusion. In core, `:partial{name="install"}` reads a shared `install.md` partial with locale fallback.
- `toc`, `breadcrumb`, `prevNext`, `feedback`, `pageInfo`, `copyPage` and `fullWidth` control individual parts of the docs layout. Leave a field unset to inherit its site default. `toc: { maxDepth: 4 }` sets the deepest level listed while keeping the site's on/off choice. Preserve existing page controls unless changing them is part of the task.

Descriptions, icons beyond site requirements, section choices and the use of optional components are editorial decisions. Preserve the site's established choices and add them when they serve the requested page.

## Verify

Use the existing site's preview or build. Check the URL, one H1 in the docs layout, the description, headings and any enabled navigation entry. For a draft or deliberately hidden page, check the intended visibility in the applicable environment. A docs-only checkout can verify source structure and links locally, while the consuming site verifies the rendered route and build warnings.
