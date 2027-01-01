import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Nuxt } from '@nuxt/schema';

/** `build/prerender/watched-entry.mjs` under the name Nitro gets. */
const ENTRY = 'duxt-watched-prerenderer.mjs';

/** Fails a build that ends while Nitro waits for a page or a `close` hook. */
export default function duxtUnfinishedBuild(_options: unknown, nuxt: Nuxt) {
  if (nuxt.options.dev) return;

  nuxt.hook('nitro:init', (nitro) => {
    nitro.hooks.hook('prerender:init', (renderer) => {
      renderer.hooks.hook('compiled', () => {
        const output = renderer.options.rollupConfig?.output;
        const configured = output?.entryFileNames;
        const name = typeof configured === 'string' ? configured : 'index.mjs';
        if (name === ENTRY) return;

        const entry = readFileSync(
          new URL('../build/prerender/watched-entry.mjs', import.meta.url),
          'utf8'
        );
        const { serverDir } = renderer.options.output;
        // A URL as Nitro itself would import, whatever the name is made of.
        const bundle = pathToFileURL(resolve(serverDir, name)).href;
        writeFileSync(
          join(serverDir, ENTRY),
          entry.replace("'./index.mjs'", () => JSON.stringify(bundle))
        );
        // Nitro asks this option which file to import once the build is done.
        renderer.options.rollupConfig = {
          ...renderer.options.rollupConfig,
          output: { ...output, entryFileNames: ENTRY }
        } as typeof renderer.options.rollupConfig;
      });
    });
  });
}
