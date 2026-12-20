# Pages and frontmatter

<!-- BEGIN GENERATED DUXT REFERENCE -->

Source version `duxt@v0.26.0`. <!-- duxt-release -->

The matching Duxt release tag identifies the published reference set. Copies from development commits are unpublished snapshots.

## Frontmatter in the core page collection

Write YAML frontmatter on a Markdown page. The table shows the merged page schema and its defaults. The parser can populate required storage fields. Write a title and description explicitly so Duxt has the labels and summaries it needs.

Set `navigation: false` to hide the sidebar entry. Content’s stored navigation schema lists three required object keys. Its navigation renderer merges individual overrides, so an author can supply just the key to change, for example `navigation: { title: Setup }`.

| Field | Type | Stored row | Default |
| --- | --- | --- | --- |
| `title` | `string` | Required | — |
| `description` | `string` | Required | — |
| `seo` | `{ title?: string; description?: string } & { [key: string]: unknown }` | Optional | `{}` |
| `navigation` | `boolean \| { title: string; description: string; icon: string }` | Optional | `true` |
| `type` | `string` | Optional | — |
| `icon` | `string` | Optional | — |
| `navigationRank` | `number` | Optional | — |
| `navigationGroup` | `string` | Optional | — |
| `layout` | `string` | Optional | — |
| `since` | `string` | Optional | — |
| `toc` | `boolean \| { maxDepth?: number }` | Optional | — |
| `breadcrumb` | `boolean \| null` | Optional | — |
| `prevNext` | `boolean \| null` | Optional | — |
| `feedback` | `boolean \| null` | Optional | — |
| `pageInfo` | `boolean \| null` | Optional | — |
| `copyPage` | `boolean \| null` | Optional | — |
| `fullWidth` | `boolean \| null` | Optional | — |
| `search` | `boolean` | Optional | `true` |
| `redirectFrom` | `Array<string>` | Optional | — |
| `editions` | `{ [key: string]: string }` | Optional | — |
| `date` | `string` | Optional | — |
| `sitemap` | `{ loc?: string; lastmod?: string (format date); changefreq?: "always" \| "hourly" \| "daily" \| "weekly" \| "monthly" \| "yearly" \| "never"; priority?: number; images?: Array<{ loc: string; caption?: string; geo_location?: string; title?: string; license?: string }>; videos?: Array<{ content_loc: string; player_loc?: string; duration?: string; expiration_date?: string (format date); rating?: number; view_count?: number; publication_date?: string (format date); family_friendly?: boolean; tag?: string; category?: string; restriction?: { relationship?: "allow"; value?: string }; gallery_loc?: string; price?: string; requires_subscription?: boolean; uploader?: string }> }` | Optional | — |

Development includes drafts matching `**/*.draft.md`. Production excludes them. The default partial exclusion is `**/_partials/**`. Both globs can be overridden on a source.

The default TOC is visible through `h3`. With `duxt.toc.enabled: false` and `duxt.breadcrumb: false`, omitting both fields gives `toc: false` and `breadcrumb: false`. Setting both fields to `true` gives `toc: true` and `breadcrumb: true`. Accepted `toc.maxDepth` values: `2`, `3`, `4`, `5`, `6`. In the same example, `toc: { maxDepth: 6 }` gives `toc: false` and a depth of `h6`. `search: false` on `/install` excludes the page from Duxt discovery.

### Build-populated and generated page data

| Field | Type | Stored row | Default |
| --- | --- | --- | --- |
| `id` | `string` | Required | — |
| `stem` | `string` | Required | — |
| `extension` | `"md" \| "yaml" \| "yml" \| "json" \| "csv" \| "xml"` | Required | — |
| `meta` | `{ [key: string]: unknown }` | Required | — |
| `path` | `string` | Required | — |
| `body` | `{ type: string; children?: unknown; toc?: unknown }` | Required | — |
| `release` | `string` | Optional | — |
| `rawbody` | `string` | Optional | — |
| `releaseDateLabel` | `string` | Optional | — |
| `compare` | `string` | Optional | — |
| `lastUpdated` | `string` | Optional | — |
| `contributors` | `Array<{ name: string; commits: number; username?: string }>` | Optional | — |

Site collections and integrations may add fields. Verify those fields in the target schema.

<!-- END GENERATED DUXT REFERENCE -->

## Write and verify a page

Find the source's configured path, ref and locale tree. Follow neighboring pages for filenames, editorial style and sidebar placement. For a route change, use [Navigation, links and translations](navigation.md).

For an ordinary docs page, give the frontmatter a title and description. Start the body with prose or a level-two heading so the rendered page uses the title as its single H1. Use [the worked example](../examples/new-page.md) for a complete page. Preserve custom fields and the owner's visibility choices when editing.

Use the site's preview or build to check the URL, H1, description, headings and any enabled navigation entry. For a draft or deliberately hidden page, check the intended visibility in the applicable environment.
