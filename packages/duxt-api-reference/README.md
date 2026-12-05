# @kirchdev/duxt-api-reference

API reference for [duxt](https://duxt.app): an OpenAPI document or a Bruno
collection becomes reference pages, with a client that sends the request from
the reader's browser and code samples beside it. Extend the core first, then
this layer:

```ts
export default defineNuxtConfig({
  extends: ['@kirchdev/duxt', '@kirchdev/duxt-api-reference']
})
```

Then declare a section on a source in `app.config.ts`:

```ts
generated: [
  { type: 'openapi', path: 'openapi.yaml', label: 'API' },
  { type: 'bruno', path: 'bruno', label: 'Requests' }
]
```

The layer registers the `openapi` and `bruno` section types and the `reference`
page type, and ships the try-it client, its JSON body editor (CodeMirror, loaded
on demand), the request samples (`duxt.requestSamples`, `duxt.sampleLanguages`)
and the landing page's `operation` demo. A Bruno collection's downloadable
archive is written at build time.

> [!NOTE]
> Up to duxt 0.14 this was part of `@kirchdev/duxt`. A site that declares an
> `openapi` or `bruno` section without this layer fails the build naming it.
> The `openapi-*`, `bruno-*` and `sections-*` exports moved here unchanged.

Reference: [duxt.app/add-ons/api-reference](https://duxt.app/add-ons/api-reference).

[MIT](LICENSE) © [Titus Kirch](https://github.com/TitusKirch/) / [IT-Dienstleistungen Titus Kirch](https://kirch.dev)
