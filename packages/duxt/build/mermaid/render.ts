import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { mermaidConfig, mermaidTemplateId } from '../../app/utils/mermaid-svg';
import type { MermaidThemes } from '../../app/utils/mermaid-svg';
import { launchBrowser } from '../browser';

export async function renderMermaidSources(
  executable: string,
  sources: Iterable<string>
) {
  const browser = await launchBrowser(executable);
  const diagrams = new Map<string, MermaidThemes>();
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    await page.route('**/*', (route) => route.abort());
    await page.setContent('<!doctype html><html><body></body></html>');
    const script = fileURLToPath(
      import.meta.resolve('mermaid/dist/mermaid.min.js')
    );
    await page.addScriptTag({ content: await readFile(script, 'utf8') });

    for (const source of sources) {
      const pair = await page.evaluate(
        async ({ source, id, light, dark }) => {
          const { mermaid } = window as Window & {
            mermaid?: (typeof import('mermaid'))['default'];
          };
          if (!mermaid) throw new Error('Mermaid did not load in Chromium.');
          try {
            mermaid.initialize(light);
            const first = await mermaid.render(id, source);
            mermaid.initialize(dark);
            const second = await mermaid.render(id, source);
            return { light: first.svg, dark: second.svg };
          } catch {
            // Invalid or unsupported source can still use the component's client fallback.
            return null;
          } finally {
            document.getElementById(`d${id}`)?.remove();
          }
        },
        {
          source,
          id: mermaidTemplateId,
          light: mermaidConfig(false),
          dark: mermaidConfig(true)
        }
      );
      if (pair) diagrams.set(source, pair);
    }
    return diagrams;
  } finally {
    await browser.close();
  }
}
