import { fileURLToPath } from 'node:url';

export default defineNuxtConfig({
  nitro: {
    // A scan directory beyond the layers' `server/` (#203, round 4): Nitro
    // serves `/metrics` from it, so no edition redirect may take that path.
    scanDirs: [fileURLToPath(new URL('./scan-dir', import.meta.url))]
  }
});
