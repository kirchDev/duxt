---
title: duxt documentation
description: A Nuxt layer that turns a repository's docs folder into a versioned, multi-repo documentation site.
icon: lucide:book-open-text
navigation: false
---

duxt is a Nuxt layer for documentation sites. Extend it, put Markdown in `docs/`, and you have a documentation site with navigation, a table of contents, search, a theme, `llms.txt` and an MCP server.

```ts [nuxt.config.ts]
export default defineNuxtConfig({
  extends: ['@kirchdev/duxt']
});
```

For a single `docs/` folder, that line is all the setup. You write no collection, no layout and no `content.config.ts`. [Installation](/getting-started/installation) takes you from there to a running site.

Install duxt, write Markdown, then come back for the feature you need. Each feature has one page, with its contents on the right.

## Get started

The path from an empty folder to a running site, how configuration merges, how duxt is built, and how it compares with other tools.

::page-cards{path="/getting-started"}
::

## Writing pages

Pages, Markdown and the components you write into it.

::page-cards{path="/writing"}
::

## Sources and versions

Repositories, versions, languages and editions.

::page-cards{path="/sources"}
::

## API docs and more

OpenAPI, Bruno, changelogs, Terraform providers, wikis and your own section types.

::page-cards{path="/content-types"}
::

## Customise

Theme, navigation, keyboard shortcuts and extension layers.

::page-cards{path="/customization"}
::

## Feedback and analytics

Page feedback, analytics events, consent and PostHog.

::page-cards{path="/analytics"}
::

## Search, SEO and AI

SEO, `llms.txt` and MCP, Typesense and Meilisearch.

::page-cards{path="/discovery"}
::

## Build and deploy

Deploying, caching, build checks, devtools, databases and content bundles.

::page-cards{path="/operations"}
::

## Reference

Configuration keys, frontmatter, source options, Markdown and layer components, composables, routes and the CLI.

::page-cards{path="/reference"}
::

## About duxt

Icons, branding, credits and dependency security.

::page-cards{path="/about"}
::

## Contributing

How the duxt repository is laid out, checked, branched, released and deployed.

::page-cards{path="/contributing"}
::

::callout{type="info" title="Found a mistake?"}
If something on these pages is wrong or out of date, [open an issue](https://github.com/kirchDev/duxt/issues).
::
