# Navigation, links and translations

This reference describes `duxt@v0.26.0`. Identify the source's logical content path separately from its rendered URL, which may have repository, version, edition or locale segments. Check the consuming site's active source and locale settings to resolve those segments.

## Reorder a page or update navigation

Numeric filename and folder prefixes set the default order and are stripped from the route. `1.guides/2.deploy.md` maps to `/guides/deploy` within its source. Changing only a numeric prefix leaves the URL unchanged and needs no redirect. Check `navigationRank` and `navigationGroup` before reordering. When a sibling sets either, ranked pages sort first by ascending rank, then title, and grouped pages follow the ungrouped list.

Keep folder `.navigation.yml` files, localized labels and icons, page-level `navigation` overrides and the sidebar's section boundaries. In each locale tree, the folder metadata lives beside the translated pages. If the site configures `duxt.navigation` or `duxt.sections`, check those entries and nested `children` for affected links while preserving their labels and order.

## Resolve links and anchors

Within a source, use paths like `[Install](/guides/install#requirements)`. Duxt carries the current source, version and locale through the rendered link. Use `~/` for a link deliberately rooted at the site, such as a link to another source. It still carries the reader's locale. Preserve query strings, exact heading fragments, external URLs and existing explicit routes where they are intentional. Check rendered heading IDs instead of inferring them from translated text. Also check file-relative images or assets if the directory changes.

## Move a page and its counterparts

1. Inventory the current and destination paths in each affected source and locale. Check for collisions and locate inbound and outbound links, heading anchors, sidebar entries, `editions` mappings or other counterpart references. Check the source's locale entries for translations in other directories, repositories or refs. Pause a move that would break a counterpart you cannot access or coordinate.
2. Move each existing counterpart to the same new logical path within its own tree. The default locale lives directly in the source root. Other locales may be folders or have their own `path`, `repo` and `ref`. Keep locale-specific prose, labels, anchors and navigation metadata. Leave intentional translation gaps in place so the new path still falls back through the target site's language chain.
3. Update links and counterpart references to the new path. Keep existing `redirectFrom` entries and append each former route as a leading-slash path relative to the source root, such as `/guides/install`. Leave out repository, version and locale segments, numeric file prefixes, and the file extension. Duxt builds prefixed redirects for the routes a page is served under.
4. Rebuild and verify the destination and former addresses on the relevant locale and version routes. Check redirects, fragment targets, the sidebar and language switching. For an intentional gap, check the fallback page. Report checks that require an external consuming site separately from what you can establish from source.

See the [translated move example](../examples/translated-move.md) for the corresponding file and link edits.
