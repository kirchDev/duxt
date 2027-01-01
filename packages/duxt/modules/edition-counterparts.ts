import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Nuxt } from '@nuxt/schema';
import { readDuxtBuildConfig } from '../build/config/duxt-app-config';
import {
  duxtManifest,
  duxtSectionTypes
} from '../build/sections/sections-resolve';
import { resolveLatestRefs } from '../build/sources/sources-git';
import { readContentCache } from '../build/content/content-cache';
import { recordEditions, resolveEditions } from '../build/sources/editions';
import { sectionTargetsByCollection } from '../build/content/section-routing';
import { duxtRedirectTables } from './redirects';
import { editionCounterparts } from '../build/sources/edition-counterparts';

/**
 * The edition switcher's targets, resolved at build time (#194) and shipped
 * to the app as `#build/duxt-edition-counterparts.mjs`.
 *
 * A template rather than app config: Content has parsed the pages by the time
 * Nuxt writes its templates, and not yet when `app.config` is merged. A
 * declared counterpart naming no page throws here, which fails the build.
 * A site without editions gets an empty table.
 */
export default function duxtEditionCounterparts(_options: unknown, nuxt: Nuxt) {
  const layerDir = fileURLToPath(new URL('..', import.meta.url));
  const dirs = [
    ...nuxt.options._layers.flatMap((entry) => [
      entry.config.rootDir,
      entry.config.srcDir
    ]),
    layerDir
  ].filter(Boolean) as string[];

  const config = readDuxtBuildConfig(dirs);
  const declared = resolveLatestRefs(config?.sources ?? [{ path: 'docs' }]);
  const editions = resolveEditions(declared, config?.editions);
  const sources = recordEditions(
    duxtManifest(
      declared,
      config?.sourceOptions ?? {},
      duxtSectionTypes(config?.sectionTypes)
    ),
    editions
  );
  const fallbacks = Object.fromEntries(
    (config?.editions?.items ?? []).map((item) => [item.source, item.fallback])
  );

  nuxt.options.build.templates.push(
    {
      filename: 'duxt-edition-counterparts.mjs',
      getContents: () => {
        const pages =
          editions.length > 1
            ? readContentCache(
                nuxt,
                sources.map((source) => source.collection),
                false,
                { shared: true }
              )
            : undefined;
        const targets = sectionTargetsByCollection(
          duxtRedirectTables(nuxt),
          sources
        );
        const table = pages
          ? editionCounterparts(
              pages.filter(
                (page) => !targets.get(page.collection)?.[page.path]
              ),
              sources,
              editions,
              fallbacks
            )
          : {};
        return `export default ${JSON.stringify(table)};\n`;
      }
    },
    {
      filename: 'types/duxt-edition-counterparts.d.ts',
      write: true,
      getContents: () =>
        [
          "declare module '#build/duxt-edition-counterparts.mjs' {",
          '  const table: Record<string, Record<string, {',
          '    edition: string;',
          '    title?: string;',
          '    targets: Record<string, Record<string, { to: string; exact: boolean; rank: number }>>;',
          '  }>>;',
          '  export default table;',
          '}',
          ''
        ].join('\n')
    }
  );

  nuxt.hook('prepare:types', ({ references }) => {
    references.push({
      path: join(nuxt.options.buildDir, 'types/duxt-edition-counterparts.d.ts')
    });
  });
}
