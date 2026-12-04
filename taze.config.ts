import { defineConfig } from 'taze';

export default defineConfig({
  // A workspace: the root carries only the meta tooling, and every dependency
  // the layer and the site run on lives in `packages/*` and `apps/*`.
  recursive: true,
  ignorePaths: ['**/node_modules/**'],
  // Nuxt is pinned to 4.6.1 (#218): later releases exhaust the dev server's
  // heap. Drop this once the pin in pnpm-workspace.yaml goes.
  exclude: [
    'nuxt',
    '@nuxt/kit',
    '@nuxt/schema',
    '@nuxt/vite-builder',
    '@nuxt/nitro-server'
  ]
});
