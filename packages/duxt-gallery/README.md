# @kirchdev/duxt-gallery

An opt-in directory for projects, tools, websites and other listings on a duxt site.

## Install

The layer requires duxt 0.23 or later in the 0.x series.

```sh
pnpm add @kirchdev/duxt-gallery
```

```ts
export default defineNuxtConfig({
  extends: ['@kirchdev/duxt', '@kirchdev/duxt-gallery']
});
```

The directory opens at `/showcase` under your site's locale routing. Add its link to your own navigation.

## Entries and previews

Create a folder under `showcase/` for each entry. Put `entry.json` and `preview.webp` together. For a website at `https://example.org/docs`, use `showcase/example.org/docs/`. Use lowercase canonical HTTPS URLs with no port, trailing slash, query or fragment. For an entry without a website, use `<kind>/<slug>`, such as `showcase/tool/markcheck/`.

```json
{
  "kind": "tool",
  "name": "Markcheck",
  "description": "Checks links and code blocks in Markdown documents.",
  "added": "2026-12-15",
  "category": "writing",
  "packages": ["markcheck-cli"],
  "previewAlt": "A terminal showing the results of a link check"
}
```

`kind`, `name`, `description` and `added` are required. The description is one text value of up to 160 characters. Use a valid `YYYY-MM-DD` date and add a `website` when its kind requires one. `category`, `official`, `packages` and `previewAlt` are optional. Set `official` to `true` for entries you designate as official. Other entries appear as community entries when that facet is enabled. Package identifiers are strings defined by your project.

Use a local 16:9 WebP of at most 350 KiB. A malformed entry or invalid or missing preview fails the build with its file path. An absent or empty directory shows a localized empty state.

## Configure the directory

Set build options and entry kinds in `nuxt.config.ts` under `appConfig.gallery`.

```ts
export default defineNuxtConfig({
  extends: ['@kirchdev/duxt', '@kirchdev/duxt-gallery'],
  appConfig: {
    gallery: {
      directory: 'showcase',
      entryFile: 'entry.json',
      route: '/directory',
      kinds: [
        {
          id: 'tool',
          label: { 'en-GB': 'Tool', 'fr-FR': 'Outil' },
          icon: 'lucide:wrench'
        },
        {
          id: 'website',
          label: 'Website',
          icon: 'lucide:globe',
          requiresWebsite: true
        }
      ],
      categories: [{ id: 'writing', label: 'Writing', icon: 'lucide:pen' }],
      facets: { official: true },
      messages: { 'en-GB': { title: 'Project directory' } }
    }
  }
});
```

`directory` resolves from the consuming project root. `entryFile` lets you keep an existing JSON filename. The default kind is `website`, which requires a website. Kind IDs, category IDs, and slugs use lowercase letters, digits and hyphens. An entry with a category must use a declared category. The `kind`, `category` and `packages` facets are enabled by default. `official` is opt-in. Selections match any chosen kind, category or classification within their facet, and require every selected package. `packageLabelPrefix` strips a common prefix from displayed package names.

The layer ships strings for [every locale of duxt](https://duxt.app/sources/languages); any other locale falls back to `en-GB`. Override UI strings per locale in `messages`. Kind and category labels accept a string or a locale map.

The heading counts the entries: `singularHero` stands behind 1 (in Russian also behind 21) and `hero` behind the other numbers. Languages such as Polish and Russian have a third form for numbers like 2, 3 and 4, which is `fewHero`. Without it, your `hero` is used there too. Write the forms of a language together: a `singularHero` or `fewHero` without a `hero` from the same place is used for no number but 1.

## Accept submissions

Set `appConfig.gallery.submission.url` to your submission form to show the submission controls. A consumer page at the gallery route can render `GalleryDirectory` and supply the `submission-media` slot for custom illustrations. The slot receives the first preview URLs and the `placement` (`dialog` or `card`).

The [duxt.app showcase workflow](https://github.com/kirchDev/duxt/blob/dev/.github/workflows/showcase.yml) is an optional reference for GitHub issue forms, website-owner verification and capture. The directory builds directly from committed files.
