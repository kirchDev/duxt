import type { Nuxt } from '@nuxt/schema';
import { addTemplate } from 'nuxt/kit';
import { readContentCache } from '../../../packages/duxt/build/content/content-cache';
import { DEMO_CONFIG, DEMO_INSTALL } from '../app/create/demo';
import {
  type CodeBlocks,
  collectCode,
  prepareCode
} from '../build/create-code';

/**
 * The demo and navigable app, coloured with every code preset.
 *
 * The site itself is built with one pair of Shiki themes. Only the framed page
 * imports this file, so no other page grows and no highlighter is loaded.
 */
export default function wwwCreateCode(_options: unknown, nuxt: Nuxt) {
  // Nuxt has every page fetch in advance what its entry can import later. The
  // framed page's own part is of use to that page alone.
  nuxt.hook('build:manifest', (manifest) => {
    for (const chunk of Object.values(manifest))
      if (chunk.isEntry)
        chunk.dynamicImports = chunk.dynamicImports?.filter(
          (file) => file !== 'create/framed.ts' && file !== 'create/frame.ts'
        );
  });
  addTemplate({
    filename: 'create-code.ts',
    write: true,
    async getContents() {
      const blocks: CodeBlocks = new Map();
      collectCode(
        [
          ['pre', { language: 'ts', code: DEMO_CONFIG }],
          ['package-managers', { command: DEMO_INSTALL }]
        ],
        blocks
      );
      const pages = nuxt.options._prepare
        ? []
        : readContentCache(nuxt, contentCollections(nuxt), false, {
            shared: true
          });
      for (const { content } of pages ?? []) {
        const body = content.body as { value?: unknown } | undefined;
        if (Array.isArray(body?.value)) collectCode(body.value, blocks);
      }
      return `import type { CreateCode } from '~/create/code';
export default ${JSON.stringify(await prepareCode(blocks))} as CreateCode;
`;
    }
  });
}

/** The collections of this build. The cache can still hold those of another. */
function contentCollections(nuxt: Nuxt): string[] {
  const manifest = nuxt.options.build.templates.find(
    (template) =>
      typeof template !== 'string' &&
      template.filename === 'content/manifest.ts'
  );
  const options =
    typeof manifest === 'object'
      ? (manifest.options as
          | { manifest?: { checksum?: Record<string, string> } }
          | undefined)
      : undefined;
  return Object.keys(options?.manifest?.checksum ?? {});
}
