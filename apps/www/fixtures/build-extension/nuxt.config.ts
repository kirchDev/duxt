import { fileURLToPath } from 'node:url';

export default defineNuxtConfig({
  nitro: {
    // A scan directory beyond the layers' `server/`, written RELATIVE: Nitro
    // resolves it against its own `srcDir` — the site's `server/` — not the
    // working directory (#203, rounds 4 and 5). It serves `/metrics`, so no
    // edition redirect may take that path.
    scanDirs: ['../fixtures/build-extension/scan-dir'],
    // An excluded handler is never served, so its path is owed the redirect
    // (#203, round 5).
    ignore: ['**/routes/ignored.get.ts'],
    // `scheduled.prerender.ts` is written by the prerenderer and served as a
    // file; `unscheduled.prerender.ts` is never written, so its path is owed
    // the redirect (#203, round 6).
    prerender: { routes: ['/scheduled'] },
    modules: [
      // A Nitro module registers its handler while Nitro is created — after
      // `nitro:config` — and `/late` must still reach it (#203, round 6).
      (nitro) => {
        nitro.options.handlers.push({
          route: '/late',
          handler: fileURLToPath(new URL('./nitro-late.ts', import.meta.url))
        });
      }
    ]
  }
});
