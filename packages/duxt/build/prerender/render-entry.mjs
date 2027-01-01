import { readFileSync } from 'node:fs';

/**
 * What Nitro imports instead of its prerenderer. `parallel-prerender.ts` puts
 * a copy beside that bundle, and in a JSON file which bundle it is.
 *
 * `@nuxtjs/sitemap` imports it as well, in a worker of its own. The pool
 * belongs to the process that builds, so there it is the renderer itself.
 */
const { bundle, key } = JSON.parse(
  readFileSync(new URL('./duxt-prerenderer.json', import.meta.url), 'utf8')
);
const load = () => import(bundle);

export const { localFetch, closePrerenderer } =
  globalThis[Symbol.for(key)]?.(load) ?? (await load());
