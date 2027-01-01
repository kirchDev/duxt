import { createHash } from 'node:crypto';
import type { Nuxt } from '@nuxt/schema';
import { addTemplate } from 'nuxt/kit';
import type {
  MermaidOptions,
  MermaidThemes
} from '../../app/utils/mermaid-svg';
import { readContentCache } from '../content/content-cache';
import { browserPath } from '../browser';
import { toModuleLiteral } from './serialize';

/** A source and its drawings, which are missing where Mermaid cannot draw it. */
export type MermaidDiagram = [source: string, drawings?: MermaidThemes];

/**
 * How a split build draws its diagrams once.
 *
 * Every shard and the assembly build the site again. The inventory keeps its
 * diagrams with the plan, and the others take them from there.
 */
export const splitDiagrams = Symbol.for('duxt.splitDiagrams');
export interface SplitDiagrams {
  keep?: (diagrams: MermaidDiagram[]) => void;
  /** Only where the plan has diagrams. */
  take?: (sources: ReadonlySet<string>) => MermaidDiagram[];
}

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

/** The diagrams in the options and on the pages. */
function findDiagrams(nuxt: Nuxt, options: MermaidOptions) {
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
  return sources;
}

/** Draws them, or warns and leaves them to the reader's browser. */
async function drawDiagrams(
  nuxt: Nuxt,
  options: MermaidOptions
): Promise<MermaidDiagram[] | undefined> {
  const requireBrowser = process.env.DUXT_MERMAID_REQUIRE_BROWSER === '1';
  const executable = browserPath();
  if (!executable) {
    const message =
      '[duxt] Mermaid build rendering needs an installed Chromium-family browser. Set DUXT_BROWSER to its executable.';
    if (requireBrowser) throw new Error(message);
    console.warn(`${message} Using client rendering.`);
    return;
  }

  const sources = [...findDiagrams(nuxt, options)].sort();
  if (!sources.length) return [];
  const { renderMermaidSources } = await import('./render');
  const drawn = await renderMermaidSources(executable, sources).catch(
    (error: unknown) => {
      const message =
        error instanceof Error ? error.message.split('\n')[0] : String(error);
      const failure = `[duxt] Mermaid build rendering could not start (${message}).`;
      if (requireBrowser) throw new Error(failure, { cause: error });
      console.warn(`${failure} Using client rendering.`);
    }
  );
  if (!drawn) return;
  return sources.map((source) => {
    const pair = drawn.get(source);
    return pair ? [source, pair] : [source];
  });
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
    const split = (nuxt as Nuxt & { [splitDiagrams]?: SplitDiagrams })[
      splitDiagrams
    ];
    const diagrams = split?.take
      ? split.take(findDiagrams(nuxt, options))
      : await drawDiagrams(nuxt, options);
    if (!diagrams) return;
    split?.keep?.(diagrams);

    nuxt.runWithContext(() => {
      for (const [source, pair] of diagrams) {
        if (!pair) continue;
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
    if (entries.length)
      console.info(
        split?.take
          ? `[duxt] Took ${entries.length} Mermaid diagrams from the inventory.`
          : `[duxt] Rendered ${entries.length} Mermaid diagrams in light and dark mode.`
      );
  });
}
