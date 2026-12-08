# @kirchdev/duxt-consent

Opt-in consent banner for [duxt](https://github.com/kirchDev/duxt). It holds
analytics and YouTube and Vimeo videos back until the reader agrees, in duxt's
design and in every language duxt ships.

```sh
pnpm add @kirchdev/duxt @kirchdev/duxt-consent
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  extends: ['@kirchdev/duxt', '@kirchdev/duxt-consent']
})
```

```ts
// app/app.config.ts
export default defineAppConfig({
  duxt: { legal: { privacyPolicy: '/privacy' } }
})
```

What readers see and how to connect a service of your own:
[duxt.app/customization/consent](https://duxt.app/customization/consent).

[MIT](LICENSE) © [Titus Kirch](https://github.com/TitusKirch/) /
[IT-Dienstleistungen Titus Kirch](https://kirch.dev)
