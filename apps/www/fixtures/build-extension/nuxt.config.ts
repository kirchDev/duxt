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
    // `catalog/[id].prerender.ts` is written at `/catalog/one` only, so
    // `/catalog/two` is still owed its redirect; a wildcard prerender rule
    // writes nothing by itself, so `/wild/lost` is too (#203, round 7).
    prerender: { routes: ['/scheduled', '/catalog/one'] },
    routeRules: { '/wild/**': { prerender: true } },
    modules: [
      // A Nitro module registers its handler while Nitro is created — after
      // `nitro:config` — and `/late` must still reach it (#203, round 6),
      // with the header the module set on the same rule (round 7).
      (nitro) => {
        nitro.options.handlers.push({
          route: '/late',
          handler: fileURLToPath(new URL('./nitro-late.ts', import.meta.url))
        });
        const rules = nitro.options.routeRules as Record<string, object>;
        rules['/late'] = {
          ...rules['/late'],
          headers: { 'x-module-rule': 'edition-fixture' }
        };
      }
    ]
  }
});
