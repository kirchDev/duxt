import { fileURLToPath } from 'node:url';

export default defineNuxtConfig({
  plugins: [
    fileURLToPath(
      new URL('../../../fixtures/container-width.ts', import.meta.url)
    )
  ],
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
    // Nitro renders what is left once `prerender:routes` has run and its own
    // filter has had its say: `/skipped` and `/disabled` are scheduled but
    // never written, `/hooked` is written though only a hook scheduled it
    // (#203, round 8).
    // `/php/scheduled` is rendered so that the prerenderer discovers
    // `/crawled` from it mid-run (`server/plugins/discover-crawled.ts`,
    // round 9).
    prerender: {
      routes: [
        '/scheduled',
        '/catalog/one',
        '/skipped',
        '/disabled',
        '/php/scheduled',
        // Written as `slash/index.html` (round 10).
        '/slash/',
        // Seeded, then removed by a hook below: never written (round 10).
        '/removed'
      ],
      ignore: ['/skipped']
    },
    routeRules: {
      '/wild/**': { prerender: true },
      '/disabled': { prerender: false },
      // The site owns `/php/owned`'s former URL; a `redirectFrom` yields to
      // it (round 9).
      '/php/owned-old': { headers: { 'x-owned': 'edition-fixture' } }
    },
    modules: [
      // A Nitro module registers its handler while Nitro is created — after
      // `nitro:config` — and `/late` must still reach it (#203, round 6),
      // with the header the module set on the same rule (round 7).
      (nitro) => {
        nitro.options.handlers.push({
          route: '/late',
          handler: fileURLToPath(new URL('./nitro-late.ts', import.meta.url))
        });
        nitro.hooks.hook('prerender:routes', (routes) => {
          routes.add('/hooked');
          routes.delete('/removed');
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
