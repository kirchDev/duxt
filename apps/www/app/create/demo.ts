/** The same samples go into the component demo and its build-time highlighting. */
export const DEMO_INSTALL = 'add -D @kirchdev/duxt';
export const DEMO_CONFIG = `export default defineNuxtConfig({
  extends: ['@kirchdev/duxt'],
  devtools: {
    enabled: true
  }
})`;

/** One preview at a time, in the same MiniMark shape ContentRenderer reads.
 * A remote recording belongs on its own page, outside the local playground. */
export function localExamples(body: unknown) {
  const { type, value } = (body ?? {}) as { type?: string; value?: unknown[] };
  if (type !== 'minimark' || !Array.isArray(value)) return [];
  return value.flatMap((node, index) => {
    if (!Array.isArray(node) || node[0] !== 'preview') return [];
    const child = node[2];
    if (!Array.isArray(child) || typeof child[0] !== 'string' || child[1]?.cast)
      return [];
    return [{ index, tag: child[0], content: { type, value: [node] } }];
  });
}
