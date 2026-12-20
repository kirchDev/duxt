# Navigation, links and translations

<!-- BEGIN GENERATED DUXT REFERENCE -->

Source version `duxt@v0.27.1`. <!-- duxt-release -->

The matching Duxt release tag identifies the published reference set. Copies from development commits are unpublished snapshots.

## Page fields and link forms

| Field | Type | Stored row | Default |
| --- | --- | --- | --- |
| `navigation` | `boolean \| { title: string; description: string; icon: string }` | Optional | `true` |
| `icon` | `string` | Optional | — |
| `navigationRank` | `number` | Optional | — |
| `navigationGroup` | `string` | Optional | — |
| `redirectFrom` | `Array<string>` | Optional | — |
| `editions` | `{ [key: string]: string }` | Optional | — |

For siblings Install, Advanced (group More) and Start (rank 1), the order is Start, Install, More (Advanced). In a source with prefix `/sdk`, `/install#cli` resolves to `/sdk/install#cli` and `~/help` resolves to `/help` before localization.

Numeric prefixes set the default file order. Folder metadata is written in `.navigation.yml`.

For a page at `/sdk/v2/install` in a source with prefix `/sdk/v2` and locale `fr`, `redirectFrom: ['/setup']` produces `/sdk/v2/setup` → `/sdk/v2/install` (301), `/fr/sdk/v2/setup` → `/fr/sdk/v2/install` (301).

With a page at `/go/setup` in the Go edition, `editions: { go: /setup }` on `/js/install` resolves to `/go/setup`.

The site can supply menus in `duxt.navigation` and a documentation section row in `duxt.sections`. Their objects use these shapes.

```ts
type DuxtText = string | Record<string, string>;

interface DuxtLink {
    label: DuxtText;
    docs?: boolean;
    to?: string;
    icon?: string;
    description?: DuxtText;
    external?: boolean;
    children?: DuxtLink[];
    menu?: 'dropdown' | 'mega';
    columns?: number;
    width?: string;
    divided?: boolean;
    span?: number;
    hideLabel?: boolean;
    display?: 'row' | 'feature' | 'card' | 'callout' | 'more';
    image?: string;
    badge?: DuxtText;
    component?: string;
}

interface DuxtSection extends DuxtLink {
    pageIcon?: string;
}
```

A source can specify separate locale paths, repositories and refs. Work with the target source’s fallback chain when moving translated pages.

<!-- END GENERATED DUXT REFERENCE -->

## Move a page and its counterparts

1. Identify the source's logical content path and the rendered URL, including any version, edition and locale segments. Check for collisions and locate inbound and outbound links, heading anchors, sidebar entries and edition mappings. Pause a move that would break a counterpart you cannot access or coordinate.
2. Move each existing counterpart to the same new logical path within its own tree. Keep locale-specific prose, labels, anchors and folder metadata. Preserve intentional gaps so readers continue to reach the site's fallback page.
3. Update links and counterpart references. Keep existing redirects and append the former logical path when the move changes the URL. Preserve query strings, exact heading fragments and intentional external links. Check file-relative images and assets if the directory changes.
4. Rebuild and verify the destination and former addresses on the relevant locale and version routes. Check redirects, fragment targets, the sidebar and language switching.

See the [translated move example](../examples/translated-move.md) for the corresponding file and link edits.
