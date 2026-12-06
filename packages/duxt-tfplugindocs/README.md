# @kirchdev/duxt-tfplugindocs

Terraform and OpenTofu provider docs for [duxt](https://duxt.app): the
`tfplugindocs` source flavor reads the Markdown tree tfplugindocs generates,
keeps its categories and subcategories in the navigation and names each page
after its heading. Extend the core first, then this layer:

```ts
export default defineNuxtConfig({
  extends: ['@kirchdev/duxt', '@kirchdev/duxt-tfplugindocs']
})
```

Then mark the source holding the generated `docs/`:

```ts
sources: [
  { repo: 'acme/terraform-provider-acme', path: 'docs', flavor: 'tfplugindocs' }
]
```

Build-time only: the layer adds nothing to the browser.

> [!NOTE]
> Up to duxt 0.14 the flavor was part of `@kirchdev/duxt`. A source with
> `flavor: 'tfplugindocs'` and no layer fails the build naming this package.

Guide: [Publish Terraform provider docs](https://duxt.app/guides/publish-terraform-provider-docs).

[MIT](LICENSE) © [Titus Kirch](https://github.com/TitusKirch/) / [IT-Dienstleistungen Titus Kirch](https://kirch.dev)
