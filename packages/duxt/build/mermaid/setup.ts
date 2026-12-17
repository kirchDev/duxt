import { createHash } from 'node:crypto';
import { join } from 'node:path';
import type { Nuxt } from '@nuxt/schema';
import { addTemplate, updateTemplates } from 'nuxt/kit';
import type { MermaidOptions } from '../../app/utils/mermaid-svg';
import { readContentManifest } from '../content/content-compatibility';
import { readContentCache } from '../content/content-cache';
import { browserPath } from '../browser';

function collectMermaid(nodes: unknown[], sources: Set<string>) {
  for (const node of nodes) {
    if (!Array.isArray(node)) continue;
    const [tag, props, ...children] = node;
    if (
      (tag === 'mermaid' || (tag === 'pre' && props?.language === 'mermaid')) &&
      typeof props?.code === 'string'
    ) {
      const source = props.code.trim();
      if (source) sources.add(source);
    }
    collectMermaid(children, sources);
  }
}

export function setupMermaid(nuxt: Nuxt, options?: MermaidOptions) {
  const entries: string[] = [];
  addTemplate({
    filename: 'duxt-mermaid.ts',
    write: true,
    getContents: () =>
      `export default new Map<string, () => Promise<{ light: string; dark: string }>>([\n${entries.join(',\n')}\n]);`
  });

  if (!options?.build) return;
  nuxt.hook('build:before', async () => {
    if (nuxt.options._prepare) return;
    const executable = browserPath();
    if (!executable) {
      console.warn(
        '[duxt] Mermaid build rendering needs an installed Chromium-family browser. Set DUXT_BROWSER to its executable. Using client rendering.'
      );
      return;
    }

    // Content's manifest and parse cache have been filled by modules:done,
    // including pages served from the cache and pages from remote repositories.
    const sources = new Set(
      options.sources?.map((source) => source.trim()).filter(Boolean)
    );
    const manifest =
      nuxt.vfs[join(nuxt.options.buildDir, 'content/manifest.ts')];
    if (manifest) {
      const { checksums } = readContentManifest(manifest);
      for (const { content } of readContentCache(
        nuxt,
        Object.keys(checksums)
      ) ?? []) {
        for (const body of [content.body, content.excerpt]) {
          const tree = body as { type?: string; value?: unknown[] } | undefined;
          if (tree?.type === 'minimark' && Array.isArray(tree.value))
            collectMermaid(tree.value, sources);
        }
      }
    }

    if (!sources.size) return;
    const { renderMermaidSources } = await import('./render');
    const diagrams = await renderMermaidSources(
      executable,
      [...sources].sort()
    ).catch((error: unknown) => {
      const message =
        error instanceof Error ? error.message.split('\n')[0] : String(error);
      console.warn(
        `[duxt] Mermaid build rendering could not start (${message}). Using client rendering.`
      );
    });
    if (!diagrams) return;

    for (const [source, pair] of diagrams) {
      const key = createHash('sha256').update(source).digest('hex');
      const filename = `duxt-mermaid/${key}.mjs`;
      addTemplate({
        filename,
        write: true,
        getContents: () => `export default ${JSON.stringify(pair)};`
      });
      entries.push(
        `[${JSON.stringify(source)}, () => import(${JSON.stringify(`#build/${filename}`)}).then(module => module.default)]`
      );
    }
    await updateTemplates({
      filter: ({ filename }) =>
        filename === 'duxt-mermaid.ts' ||
        Boolean(filename?.startsWith('duxt-mermaid/'))
    });
  });
}
