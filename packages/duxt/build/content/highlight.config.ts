import type { AsyncLocalStorage } from 'node:async_hooks';
import type { HighlighterCore } from 'shiki';

const key = Symbol.for('duxt.setupShiki');
const context = globalThis as typeof globalThis & {
  [key]?: AsyncLocalStorage<(highlighter: HighlighterCore) => Promise<void>>;
};

export default {
  shiki: {
    setup: (highlighter: HighlighterCore) =>
      context[key]?.getStore()?.(highlighter)
  }
};
