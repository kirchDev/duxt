export default defineNuxtConfig({
  nitro: {
    // A scan directory beyond the layers' `server/`, written RELATIVE: Nitro
    // resolves it against its own `srcDir` — the site's `server/` — not the
    // working directory (#203, rounds 4 and 5). It serves `/metrics`, so no
    // edition redirect may take that path.
    scanDirs: ['../fixtures/build-extension/scan-dir'],
    // An excluded handler is never served, so its path is owed the redirect
    // (#203, round 5).
    ignore: ['**/routes/ignored.get.ts']
  }
});
