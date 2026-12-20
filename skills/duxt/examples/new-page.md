# Add a page with one H1

## Request and starting context

Add a published “Check the service” page to the existing Guides section. The site's lockfile resolves `@kirchdev/duxt` to `0.26.0`. It serves the default unprefixed `docs/` source in the ordinary docs layout. `docs/1.guides/.navigation.yml` already names the section, `1.install.md` already exists, and the next numeric position is free. The site uses the stock page schema and core MDC registration for these pages.

## Resulting file

```mdc [docs/1.guides/2.check-service.md]
---
title: Check the service
description: Check that the service responds after installation.
---

Use the status command to confirm the service is running.

## Run the status command

Run `harbour status` from the directory where you installed the service.

::callout{type="tip"}
If the command is missing, revisit [Installation](/guides/install).
::
```

The frontmatter supplies the title and description. The body heading becomes an H2 and the callout uses the core `callout` default slot. The existing Guides section already covers the new file.

## Verify at the target

1. Compare the site's resolution with `duxt@v0.26.0`. The release's page guidance describes the generated H1, and its core `Callout.vue` defines the `type` prop and Markdown body slot.
2. Start the existing site's preview and open `/guides/check-service`. Count H1 elements in the rendered document. Expect one, with the text `Check the service`. Expect `Run the status command` to appear as an H2.
3. Confirm the new sidebar entry follows Installation, the callout renders, and its Installation link opens `/guides/install`. The site's build should report no missing metadata warning for the new page.
