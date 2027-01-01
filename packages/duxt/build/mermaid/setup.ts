import { createHash } from 'node:crypto';
import type { Nuxt } from '@nuxt/schema';
import { addTemplate } from 'nuxt/kit';
import type { MermaidOptions } from '../../app/utils/mermaid-svg';
import { readContentCache } from '../content/content-cache';
import { browserPath } from '../browser';
import { toModuleLiteral } from './serialize';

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
  // Register the diagram templates before Nuxt snapshots the app templates for
  // production bundling. At this point Content has already parsed its sources.
  nuxt.hooks.hookOnce('app:resolve', async () => {
    if (nuxt.options._prepare) return;
    const requireBrowser = process.env.DUXT_MERMAID_REQUIRE_BROWSER === '1';
    const executable = browserPath();
    if (!executable) {
      const message =
        '[duxt] Mermaid build rendering needs an installed Chromium-family browser. Set DUXT_BROWSER to its executable.';
      if (requireBrowser) throw new Error(message);
      console.warn(`${message} Using client rendering.`);
      return;
    }

    const sources = new Set(
      options.sources?.map((source) => source.trim()).filter(Boolean)
    );
    // The manifest template carries the checksums of the collections Content
    // just processed. Read their parsed pages, including cache hits and remotes.
    const manifest = nuxt.options.build.templates.find(
      (template) =>
        typeof template !== 'string' &&
        template.filename === 'content/manifest.ts'
    );
    const optionsOfManifest =
      typeof manifest === 'object'
        ? (manifest.options as
            | { manifest?: { checksum?: Record<string, string> } }
            | undefined)
        : undefined;
    const checksums = optionsOfManifest?.manifest?.checksum;
    if (checksums) {
      for (const { content } of readContentCache(
        nuxt,
        Object.keys(checksums),
        false,
        { shared: true }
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
      const failure = `[duxt] Mermaid build rendering could not start (${message}).`;
      if (requireBrowser) throw new Error(failure, { cause: error });
      console.warn(`${failure} Using client rendering.`);
    });
    if (!diagrams) return;

    nuxt.runWithContext(() => {
      for (const [source, pair] of diagrams) {
        const key = createHash('sha256').update(source).digest('hex');
        const filename = `duxt-mermaid/${key}.mjs`;
        addTemplate({
          filename,
          write: true,
          getContents: () => `export default ${toModuleLiteral(pair)};`
        });
        entries.push(
          `[${toModuleLiteral(source)}, () => import(${toModuleLiteral(`#build/${filename}`)}).then(module => module.default)]`
        );
      }
    });
    if (diagrams.size)
      console.info(
        `[duxt] Rendered ${diagrams.size} Mermaid diagrams in light and dark mode.`
      );
  });
}
