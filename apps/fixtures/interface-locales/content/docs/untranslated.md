---
title: Only in English (for now).
description: No language translates this page, so every reader gets the original.
---

This sentence ends with a full stop.

1. First item.
2. Second item.

| Option | Default        |
| :----- | :------------- |
| `path` | `/docs/{slug}` |

## A heading, with a comma.

::file-tree
---
tree:
  - name: content/
    children:
      - name: index.md
  - name: .env.local
---
::

::code-group

```bash [pnpm]
pnpm add @kirchdev/duxt
```

```bash [npm]
npm install @kirchdev/duxt
```

::

::tab-group

:::tab{label="First tab"}
What the first tab holds.
:::

:::tab{label="Second tab"}
What the second tab holds.
:::

::

::field-group

:::field{name="path" type="string" required}
Where the files are.
:::

::

::accordion

:::accordion-item{label="Does it work?"}
It does.
:::

::

::terminal

```bash
$ pnpm build --filter ./docs
Done in 2.3 s.
```

::

::mermaid{code="graph LR; Left --> Right"}
::

::comparison{highlight="duxt"}
| Feature   | duxt                | Other   |
| :-------- | :------------------ | :------ |
| Offline   | yes                 | no      |
| Languages | :partly[Only some.] | unknown |
::

::package-managers{command="add @kirchdev/duxt"}
::

::youtube{id="dQw4w9WgXcQ" title="A video."}
::

## The last heading.

The page renders to its end.
