import { fileURLToPath } from 'node:url';

const layer = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineNuxtConfig({
  css: [layer('./app/assets/css/gallery.css')],
  components: [{ path: layer('./app/components'), pathPrefix: false }],
  modules: [layer('./module.ts')]
});
