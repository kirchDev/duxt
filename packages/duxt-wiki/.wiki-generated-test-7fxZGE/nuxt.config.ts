import { writeFileSync } from 'node:fs';
export default defineNuxtConfig({
  extends: [
    '/tmp/claude-0/s/125945443891/scratchpad/g2/duxt/packages/duxt',
    '/tmp/claude-0/s/125945443891/scratchpad/g2/duxt/packages/duxt-api-reference',
    '/tmp/claude-0/s/125945443891/scratchpad/g2/duxt/packages/duxt-wiki/'
  ],
  site: { url: 'https://example.com' },
  nitro: { prerender: { routes: [], crawlLinks: false } },
  modules: [
    (_o, nuxt) => {
      nuxt.hook('app:templates', () =>
        writeFileSync(
          new URL('./sources.json', import.meta.url),
          JSON.stringify(nuxt.options.appConfig.duxt.resolvedSources)
        )
      );
      nuxt.hook('components:extend', (components) =>
        writeFileSync(
          new URL('./components.json', import.meta.url),
          JSON.stringify(components.map((component) => component.pascalName))
        )
      );
    }
  ]
});
