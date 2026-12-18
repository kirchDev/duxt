import { mermaidConfig, mermaidTemplateId } from './mermaid-svg';

let queue: Promise<unknown> = Promise.resolve();
const renders = new Map<string, Promise<string>>();
const cacheSize = 64;

/** Share pending and completed renders across mounts, with separate theme entries. */
export function renderDuxtMermaid(
  source: string,
  dark: boolean
): Promise<string> {
  const key = `${dark ? 'dark' : 'light'}\0${source}`;
  const cached = renders.get(key);
  if (cached) {
    renders.delete(key);
    renders.set(key, cached);
    return cached;
  }

  // Mermaid owns global configuration. Initialize and render as one operation.
  const render = queue
    .catch(() => {})
    .then(async () => {
      const mermaid = (await import('mermaid')).default;
      mermaid.initialize(mermaidConfig(dark));
      try {
        return (await mermaid.render(mermaidTemplateId, source)).svg;
      } finally {
        document.getElementById(`d${mermaidTemplateId}`)?.remove();
      }
    });
  queue = render;
  renders.set(key, render);
  if (renders.size > cacheSize) {
    const oldest = renders.keys().next().value;
    if (oldest !== undefined) renders.delete(oldest);
  }
  void render.catch(() => {
    if (renders.get(key) === render) renders.delete(key);
  });
  return render;
}
