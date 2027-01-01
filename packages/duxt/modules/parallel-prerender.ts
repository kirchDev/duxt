import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Nuxt } from '@nuxt/schema';
import { createRenderPool } from '../build/prerender/render-pool';

/** Set on a build whose renderer has to keep what it saw in one process. */
export const oneRenderer = Symbol.for('duxt.oneRenderer');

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
        // A thread more than there are pages at once would never get one.
        const threads = Math.min(size, prerender.concurrency);
        const pool = createRenderPool(bundle, threads, () => {
          // The build fails, so no further route is worth starting.
          prerender.ignore.push(() => true);
        });

        // What Nitro imports instead of its prerenderer. Node imports a file
        // only once, and would give the next build in this folder this pool.
        //
        // `@nuxtjs/sitemap` imports it as well, in a worker of its own. The pool
        // belongs to the process that builds, so there it is the renderer itself.
        const id = randomUUID();
        const entry = `duxt-prerenderer-${id}.mjs`;
        const key = `duxt.prerenderPool:${id}`;
        writeFileSync(
          join(serverDir, entry),
          `export const { localFetch, closePrerenderer } =
  globalThis[Symbol.for(${JSON.stringify(key)})] ??
  (await import(${JSON.stringify(bundle)}));
`
        );
        // Nitro asks this option which file to import once the build is done.
        renderer.options.rollupConfig = {
          ...renderer.options.rollupConfig,
          output: { ...output, entryFileNames: entry }
        } as typeof renderer.options.rollupConfig;

        const pools = globalThis as unknown as Record<symbol, unknown>;
        pools[Symbol.for(key)] = pool;
        // Behind every module's own: `nuxt-link-checker` looks at the links in
        // this hook and asks the renderers for what was not prerendered.
        nitro.hooks.hook('prerender:done', () => {
          delete pools[Symbol.for(key)];
          pool.end();
        });
        // A build that fails does not get there. Once this one is closed, the
        // next may use its folder, and must not meet what a thread still writes.
        nitro.hooks.hook('close', () => {
          delete pools[Symbol.for(key)];
          return pool.close();
        });
      });
    });
  });
}
