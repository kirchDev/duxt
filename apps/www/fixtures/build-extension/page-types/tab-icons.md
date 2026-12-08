---
title: Tab icon fixture
description: Tabs named after files, tools and neither, rendered in the checks and never on duxt.app.
type: docs
---

## Code group

::code-group

```ts [nuxt.config.ts]
export default defineNuxtConfig({});
```

```sh [Homebrew]
brew install acme
```

```sh [cargo install]
cargo install acme
```

```sh [GitHub Actions]
gh workflow run install
```

```sh [pnpm]
pnpm add acme
```

```sh {2} [npm] icon=simple-icons:gitea line-numbers
npm install acme
npm run acme
```

```sh [Something else]
./install
```

::

## Tab group

::::tab-group

:::tab{label="macOS"}
The macOS panel.
:::

:::tab{label="Windows" icon="simple-icons:forgejo"}
The Windows panel.
:::

:::tab{label="Linux"}
The Linux panel.
:::

:::tab{label="Neither"}
A panel without an icon.
:::

::::
