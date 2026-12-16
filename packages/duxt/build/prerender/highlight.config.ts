import type { HighlighterCore } from 'shiki';

const key = Symbol.for('duxt.prerender.setupShiki');
const context = globalThis as typeof globalThis & {
  [key]?: (highlighter: HighlighterCore) => Promise<void>;
};

export default {
  shiki: {
    setup: (highlighter: HighlighterCore) => context[key]?.(highlighter)
  }
};
