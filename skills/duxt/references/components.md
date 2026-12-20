# Markdown components

This reference describes `duxt@v0.26.0`. Duxt uses Nuxt Content's MDC syntax. Start with ordinary Markdown for prose, lists, links and fences. Choose a component where its behavior serves the page. A block's name, props, slot names and children must match what the target registers. Check core `app/components/content/`, the site's component registrations and any relevant layer's exact version. Use a companion component only when the site demonstrably extends that layer and registers it.

## Common core choices

| Need | Component and contract |
| --- | --- |
| An aside with Markdown content | `::callout` takes optional `title`, `icon` and `type` (`info`, `tip`, `warning`, `danger`). It renders the body in its default slot. |
| A sequence of actions | `::steps` wraps one ordered Markdown list in its default slot. |
| Equivalent code samples | `::code-group` wraps fenced code blocks. The fence label supplies the tab name. `sync` is optional and shares the selected tab with matching groups. |
| Alternatives that need prose as well as code | `::tab-group` wraps `::tab` children. Each tab takes `label` and optional `icon` and renders its own Markdown body. |
| Disclosable sections | `::accordion` wraps `::accordion-item` blocks. Each item takes `label` and optional `icon` and renders its body as Markdown. |
| A diagram | Use a `mermaid` fence or `::mermaid` with a `code` prop. |
| A live example with a source view | `::preview` renders the default slot and accepts an optional `#code` slot containing a fence. Keep the two in sync. |
| Cards for child pages | `::page-cards` accepts an optional `path` for the section to list, expressed as a documentation path. It defaults to the current page. |

## Write and verify the block

Use inline attributes for scalar props, YAML between the opening and closing `---` lines inside a component for arrays or objects, and `#slot-name` for a named slot where supported. Keep blank lines around blocks and match the colon delimiters at each nesting level. Preserve the existing MDC structure when editing prose. The following example uses nested tabs.

```mdc
::tab-group
  :::tab{label="Local"}
  Run the command from your checkout.
  :::
  :::tab{label="Hosted"}
  Open the project's dashboard.
  :::
::
```

Check the rendered block, including each changed tab, disclosure or link as applicable. A missing component, a misspelled prop, or mismatched delimiters can show up as literal markup, missing content, or a component displaying its default. For home-page components, see [Landing pages](landing.md).
