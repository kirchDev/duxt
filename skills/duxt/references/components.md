# Markdown components

<!-- BEGIN GENERATED DUXT REFERENCE -->

Source version `duxt@v0.27.1`. <!-- duxt-release -->

The matching Duxt release tag identifies the published reference set. Copies from development commits are unpublished snapshots.

## Public Markdown components

These core MDC names can be used in Markdown. Use a block such as `::callout` for a component with a body. Use the slot names below when supplying named Markdown content. Ordinary Markdown is rendered by the internal prose components. Duxt’s release-note and devtools pages also use internal renderers.

| Component | Props (optional unless marked) | Slots |
| --- | --- | --- |
| `accordion` | — | `default` |
| `accordion-item` | `label` `string`, `icon` `string` | `default` |
| `callout` | `type` `'info' \| 'tip' \| 'warning' \| 'danger'` = `'info'`, `title` `string`, `icon` `string` | `default` |
| `code-group` | `sync` `string` | `default` |
| `comparison` | `highlight` `string` | `default` |
| `duxt-docs-link` | `to` `string` | `default` |
| `field` | `name` `string`, `type` `string`, `default` `string`, `required` `boolean` = `false` | `default` |
| `field-group` | — | `default` |
| `file-tree` | `tree` `Entry[]`, `title` `string` | — |
| `mermaid` | `code` `string` | `default` |
| `no` | — | `default` |
| `package-managers` | `command` (required) `string`, `managers` `DuxtPackageManager[]` | — |
| `page-cards` | `path` `string` | — |
| `partial` | `name` `string` | — |
| `partly` | — | `default` |
| `preview` | — | `default`, `code` |
| `since` | `version` `string`, `inline` `boolean` = `true`, `quiet` `boolean` = `false` | — |
| `steps` | — | `default` |
| `tab` | `label` `string`, `icon` `string` | `default` |
| `tab-group` | `sync` `string` | `default` |
| `terminal` | `title` `string`, `steps` `DuxtResolved<DuxtTerminalStep>[]`, `cast` `string`, `speed` `number \| string`, `maxPause` `number \| string`, `loop` `boolean` = `false`, `height` `string` | — |
| `unknown` | — | `default` |
| `vimeo` | `id` (required) `string \| number`, `title` `string` = `'Vimeo'`, `start` `string \| number` = `undefined`, `poster` `string` = `undefined`, `hash` `string` = `undefined` | — |
| `yes` | — | `default` |
| `youtube` | `id` (required) `string \| number`, `title` `string` = `'YouTube'`, `start` `string \| number` = `undefined`, `poster` `string` = `undefined` | — |

- `file-tree` uses `interface Entry { name: string; children?: Entry[]; }`.

### Terminal input

Use literal strings for text in Markdown terminal steps.

`title` — Required with `cast`: the recording's name for a screen reader.

`height` — Any CSS length. Defaults to the session's own height; `24rem` for a recording.

```ts
type DuxtResolved<T> = unknown extends T ? T : [
    NonNullable<T>,
    DuxtText
] extends [
    DuxtText,
    NonNullable<T>
] ? undefined extends T ? string | undefined : string : T extends (...args: never[]) => unknown ? T : T extends object ? {
    readonly [K in keyof T]: DuxtResolved<T[K]>;
} : T;

type DuxtTerminalStep = {
    delay?: number;
} & ({
    prompt: string;
} | {
    command: string;
} | {
    output: DuxtText;
} | {
    frames: DuxtText[];
} | {
    confirm: DuxtText;
    answer?: boolean | DuxtText;
} | {
    message: DuxtText;
    select: DuxtText[];
    pick: DuxtText;
} | {
    message: DuxtText;
    multiselect: DuxtText[];
    pick: DuxtText[];
});

type DuxtText = string | Record<string, string>;
```

Use an ordered list inside `steps`, fenced code blocks inside `code-group`, `tab` children inside `tab-group` and `accordion-item` children inside `accordion`. Use a `mermaid` fence or put the diagram in the `mermaid` component. Use `:partial{name="install"}` to include an `install.md` partial, with locale fallback.

Home-page components are listed in [Landing pages](landing.md). A site or companion layer can register additional components.

<!-- END GENERATED DUXT REFERENCE -->

## Write and verify an MDC block

Start with ordinary Markdown for prose, lists, links and fences. Choose a component where its behavior serves the page. Use inline attributes for scalar props, YAML between the opening and closing `---` lines inside a component for arrays or objects, and `#slot-name` for a named slot where supported. Keep blank lines around blocks and match the colon delimiters at each nesting level.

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

Check the rendered block, including each changed tab, disclosure or link as applicable. A missing component, a misspelled prop, or mismatched delimiters can show up as literal markup, missing content, or a component displaying its default. Use a companion component when the target extends the associated layer and registers it.
