import { appendFileSync } from 'node:fs';
export default defineNuxtConfig({
  extends: [
    '/tmp/claude-0/s/125945443891/scratchpad/g2/duxt/packages/duxt',
    '/tmp/claude-0/s/125945443891/scratchpad/g2/duxt/packages/duxt-wiki/'
  ],
  site: { url: 'https://example.com' },
  nitro: { prerender: { routes: [], crawlLinks: false } },
  hooks: {
    'content:file:afterParse': (ctx) =>
      appendFileSync(
        new URL('./parsed', import.meta.url),
        ctx.file.path + String.fromCharCode(10)
      )
  }
});
