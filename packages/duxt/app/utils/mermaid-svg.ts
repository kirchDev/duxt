export interface MermaidOptions {
  /** Render Markdown diagrams to light and dark SVGs during the build. */
  build?: boolean;
  /** Extra static sources passed to Mermaid components in Vue templates. */
  sources?: string[];
}

export type MermaidThemes = { light: string; dark: string };

export const mermaidTemplateId = 'duxt-mermaid-template';

export function mermaidInstance(svg: string, id: string) {
  // Mermaid prefixes most IDs with the root ID. Some diagram types use fixed
  // IDs for definitions such as arrowheads, which also need a per-instance name.
  const ids = new Map<string, string>();
  const markup = svg
    .replaceAll(mermaidTemplateId, id)
    .replace(/(\sid=")([^"]+)"/g, (attribute, prefix: string, name: string) => {
      if (name.startsWith(id)) return attribute;
      const scoped = `${id}-${name}`;
      ids.set(name, scoped);
      return `${prefix}${scoped}"`;
    });
  if (!ids.size) return markup;
  return markup
    .replace(
      /(url\(["']?#|\s(?:xlink:)?href="#)([^"'\s)]+)/g,
      (reference, prefix: string, name: string) =>
        ids.has(name) ? prefix + ids.get(name) : reference
    )
    .replace(
      /(\saria-(?:labelledby|describedby)=")([^"]+)"/g,
      (_attribute, prefix: string, names: string) =>
        `${prefix}${names
          .split(' ')
          .map((name) => ids.get(name) ?? name)
          .join(' ')}"`
    );
}

export function mermaidBox(svg: string) {
  const box = /viewBox="[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)"/.exec(svg);
  const width = Number(box?.[1]);
  const height = Number(box?.[2]);
  return width > 0 && height > 0 ? { width, height } : { width: 1, height: 1 };
}

export function mermaidConfig(dark: boolean) {
  return {
    startOnLoad: false,
    securityLevel: 'strict' as const,
    suppressErrorRendering: true,
    deterministicIds: true,
    theme: dark ? ('dark' as const) : ('default' as const)
  };
}
