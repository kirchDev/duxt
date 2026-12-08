# @kirchdev/duxt-posthog

Opt-in PostHog analytics for [duxt](https://github.com/kirchDev/duxt): page views
and duxt's reader events, without cookies by default. duxt itself ships no
analytics provider.

```sh
pnpm add @kirchdev/duxt @kirchdev/duxt-posthog
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  extends: ['@kirchdev/duxt', '@kirchdev/duxt-posthog']
})
```

```ts
// app/app.config.ts
export default defineAppConfig({
  duxt: { posthog: { key: 'phc_…', region: 'eu' } }
})
```

> [!IMPORTANT]
> Enable cookieless tracking in your PostHog project settings. Without it PostHog
> drops every event of the default mode, and your site shows no sign of it.

Every setting and what is sent: [duxt.app/customization/posthog](https://duxt.app/customization/posthog).

[MIT](LICENSE) © [Titus Kirch](https://github.com/TitusKirch/) /
[IT-Dienstleistungen Titus Kirch](https://kirch.dev)
