import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Nuxt } from '@nuxt/schema';

/** Nitro's table of the public files, and the functions that read it. */
const table = '#nitro-internal-virtual/public-assets-data';
const readers = '#nitro-internal-virtual/public-assets';
/** Nitro's Workers entry asks whether a path is a file, and no more. */
const expected: Record<string, RegExp> = {
  [readers]:
    /[\\/]presets[\\/]cloudflare[\\/]runtime[\\/]cloudflare-module\.mjs$/,
  [table]: /#nitro-internal-virtual\/public-assets$/
};

/** Every file below `dir` as the path it is served at. */
function publicPaths(dir: string, path = ''): string[] {
  return readdirSync(join(dir, path), { withFileTypes: true }).flatMap(
    (entry) => {
      const child = `${path}/${entry.name}`;
      const file = entry.isSymbolicLink()
        ? statSync(join(dir, child), { throwIfNoEntry: false })
        : entry;
      if (file?.isDirectory()) return publicPaths(dir, child);
      return file?.isFile() ? [decodeURIComponent(child)] : [];
    }
  );
}

/**
 * Tells this site's Worker which public files there are, and nothing else.
 *
 * Nitro reads and hashes every public file to bundle its type, ETag, date,
 * size and location. Only a server that answers from its own disk reads those.
 * The Worker asks whether a path is a file and hands the request to
 * Cloudflare's asset binding. For 65,000 files the rest was 12 of its 39 MB.
 *
 * Here and not in the layer: another site may read Nitro's table in code of its
 * own. Should this one start to, the build stops.
 */
export default function workerAssets(_options: unknown, nuxt: Nuxt) {
  nuxt.hook('nitro:init', ({ options, hooks }) => {
    if (
      options.preset !== 'cloudflare-module' ||
      options.dev ||
      options.static ||
      options.serveStatic
    )
      return;

    hooks.hook('rollup:before', (_nitro, config) => {
      const id = `\0www:${table}`;
      config.plugins = [
        {
          name: 'www:worker-assets',
          resolveId(
            this: { error: (message: string) => never },
            source: string,
            importer = ''
          ) {
            if (expected[source]?.test(importer) === false)
              this.error(
                `${importer} reads Nitro's table of the public files. modules/worker-assets.ts keeps only their paths.`
              );
            return source === table ? id : undefined;
          },
          // Read late: the prerendered pages are in the folder by now.
          load: (loaded: string) =>
            loaded === id
              ? `export default ${JSON.stringify(
                  Object.fromEntries(
                    publicPaths(options.output.publicDir)
                      .sort()
                      .map((path) => [path, 1])
                  )
                )};`
              : undefined
        },
        config.plugins
      ];
    });
  });
}
