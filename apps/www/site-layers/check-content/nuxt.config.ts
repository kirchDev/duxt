import { fileURLToPath } from 'node:url';

export default defineNuxtConfig({
  nitro: {
    publicAssets: [
      {
        dir: fileURLToPath(
          new URL('../../../demo/public/assets', import.meta.url)
        ),
        baseURL: '/fixture-assets'
      }
    ]
  }
});
