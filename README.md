<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/_assets/brand/wordmark-dark.svg">
  <img src="docs/_assets/brand/wordmark.svg" alt="duxt" width="200" />
</picture>

**Versioned docs, from the repositories you already have**

duxt is a Nuxt layer: extend it and your docs/ folder becomes a site, with theme, search, API reference and llms.txt included. Point it at other repositories, or at tags of the same one, and each becomes a version.

[![npm Version](https://img.shields.io/npm/v/@kirchdev/duxt.svg?style=flat-square&color=4f46e5)](https://www.npmjs.com/package/@kirchdev/duxt)
[![Downloads](https://img.shields.io/npm/dm/@kirchdev/duxt.svg?style=flat-square&color=4f46e5)](https://www.npmjs.com/package/@kirchdev/duxt)
[![Tests](https://img.shields.io/github/actions/workflow/status/kirchDev/duxt/ci.yml?branch=main&style=flat-square&label=tests)](https://github.com/kirchDev/duxt/actions/workflows/ci.yml)
[![Node Version](https://img.shields.io/node/v/@kirchdev/duxt.svg?style=flat-square&color=8993be)](https://www.npmjs.com/package/@kirchdev/duxt)
[![License: MIT](https://img.shields.io/npm/l/@kirchdev/duxt.svg?style=flat-square&color=10b981)](LICENSE)

**[📚 Documentation](https://duxt.app)**

</div>

---

```ts
export default defineNuxtConfig({
  extends: ['@kirchdev/duxt'],
})
```

That's it. Put your Markdown in `docs/` and you have a themed documentation site — search, navigation, table of contents, dark mode, `llms.txt` and an MCP server — with no collection, no layout and no config written by hand.

## 📦 Install & run

Create a documentation site from the [starter](starters/default) with Nuxt:

```bash
npm create nuxt@latest my-docs -- -t gh:kirchDev/duxt/starters/default
```

For an existing Nuxt project, install the layer:

```bash
pnpm add -D @kirchdev/duxt
```

In a Nuxt project, add the `extends` line above to `nuxt.config.ts`. The [installation guide](https://duxt.app/getting-started/installation) starts from the starter template and lists what the build needs; sources, versions, languages, the theme and everything else are in the [documentation](https://duxt.app).

## 🤝 Contributing

PRs welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

## 🎨 Assets & Branding

The [duxt wordmark](docs/_assets/brand/wordmark.svg) is provisional artwork typeset in Geist Bold. The [Branding page](https://duxt.app/contributing/branding) documents the colours, font licence and rebuild command.

## 🛣️ Versioning

[Semantic Versioning](https://semver.org/) via [bumpthis](https://bumpthis.dev) — see [CHANGELOG.md](CHANGELOG.md).

## 📄 License

[MIT](LICENSE) © [Titus Kirch](https://github.com/TitusKirch/) / [IT-Dienstleistungen Titus Kirch](https://kirch.dev)
