import { resolve, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Nuxt } from 'nuxt/schema';
import type { GalleryConfig } from './app/types/gallery';
import { loadGallery } from './build/entries';

export default async function duxtGallery(_options: unknown, nuxt: Nuxt) {
  const {
    directory = 'showcase',
    entryFile,
    route = '/showcase',
    ...presentation
  } = (nuxt.options.appConfig.gallery ?? {}) as GalleryConfig;
  if (
    !/^(?:\/[\p{L}\p{N}._~-]+)+$/u.test(route) ||
    posix.normalize(route) !== route
  ) {
    throw new Error('gallery.route must be a static path such as /showcase.');
  }
  nuxt.options.appConfig.gallery = presentation;

  const entries = await loadGallery(resolve(nuxt.options.rootDir, directory), {
    entryFile,
    kinds: presentation.kinds,
    categories: presentation.categories
  });
  nuxt.options.build.templates.push(
    {
      filename: 'duxt-gallery-entries.mjs',
      getContents: () =>
        [
          ...entries.map(
            ({ preview }, index) =>
              `import preview${index} from ${JSON.stringify(`${preview.replaceAll('\\', '/')}?url&no-inline`)};`
          ),
          'export default [',
          ...entries.map(
            ({ entry }, index) =>
              `  { ...${JSON.stringify(entry)}, preview: preview${index} },`
          ),
          '];'
        ].join('\n')
    },
    {
      filename: 'duxt-gallery-entries.d.mts',
      write: true,
      getContents: () =>
        [
          `import type { GalleryEntry } from ${JSON.stringify(fileURLToPath(new URL('./app/types/gallery.ts', import.meta.url)))};`,
          'declare const entries: GalleryEntry[];',
          'export default entries;'
        ].join('\n')
    }
  );
  nuxt.hook('pages:extend', (pages) => {
    if (pages.some(({ path }) => path === route)) return;
    pages.push({
      name: 'showcase',
      path: route,
      file: fileURLToPath(new URL('./app/routes/gallery.vue', import.meta.url))
    });
  });
}
