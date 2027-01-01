import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Nuxt } from '@nuxt/schema';
import {
  createRenderPool,
  type Prerenderer
} from '../build/prerender/render-pool';

/** Set on a build whose renderer has to keep what it saw in one process. */
export const oneRenderer = Symbol.for('duxt.oneRenderer');

/** `build/prerender/render-entry.mjs` under the name Nitro gets. */
const ENTRY = 'duxt-prerenderer';

/** An environment variable, because it describes the machine and not the site. */
function configuredWorkers(): number {
  const value = process.env.DUXT_PRERENDER_WORKERS || '1';
  if (!/^[1-9]\d*$/.test(value))
    throw new Error(
      `duxt: DUXT_PRERENDER_WORKERS must be a whole number from 1, got ${JSON.stringify(value)}.`
    );
  return Number(value);
}

/** Prerender on several threads where `DUXT_PRERENDER_WORKERS` asks for it. */
export default function duxtParallelPrerender(_options: unknown, nuxt: Nuxt) {
  const size = configuredWorkers();
  if (
    size === 1 ||
    nuxt.options.dev ||
    (nuxt as Nuxt & { [oneRenderer]?: boolean })[oneRenderer]
  )
    return;

  nuxt.hook('nitro:init', (nitro) => {
    nitro.hooks.hook('prerender:init', (renderer) => {
      renderer.hooks.hook('compiled', () => {
        const { prerender } = nitro.options;
        const { serverDir } = renderer.options.output;
        const output = renderer.options.rollupConfig?.output;
        const name = output?.entryFileNames;
        const bundle = pathToFileURL(
          join(serverDir, typeof name === 'string' ? name : 'index.mjs')
        ).href;
        const key = `duxt.prerenderPool:${bundle}`;
        writeFileSync(
          join(serverDir, `${ENTRY}.mjs`),
          readFileSync(
            new URL('../build/prerender/render-entry.mjs', import.meta.url)
          )
        );
        writeFileSync(
          join(serverDir, `${ENTRY}.json`),
          JSON.stringify({ bundle, key })
        );
        // Nitro asks this option which file to import once the build is done.
        renderer.options.rollupConfig = {
          ...renderer.options.rollupConfig,
          output: { ...output, entryFileNames: `${ENTRY}.mjs` }
        } as typeof renderer.options.rollupConfig;

        Object.assign(globalThis, {
          [Symbol.for(key)]: (load: () => Promise<Prerenderer>) => {
            // A thread more than there are pages at once would never get one.
            const threads = Math.min(size, prerender.concurrency);
            const pool = createRenderPool(bundle, threads, load, () => {
              // The build fails, so no further route is worth starting.
              prerender.ignore.push(() => true);
            });
            // Behind every module's own: `nuxt-link-checker` looks at the links
            // in this hook and asks the renderers for what was not prerendered.
            nitro.hooks.hook('prerender:done', pool.end);
            return pool;
          }
        });
      });
    });
  });
}
