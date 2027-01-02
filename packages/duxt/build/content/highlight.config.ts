import type { AsyncLocalStorage } from 'node:async_hooks';
import type { HighlighterCore, ShikiTransformer } from 'shiki';
import { consoleSession } from '../../app/lib/console-session.ts';

const key = Symbol.for('duxt.setupShiki');
const context = globalThis as typeof globalThis & {
  [key]?: AsyncLocalStorage<(highlighter: HighlighterCore) => Promise<void>>;
};

const consoleOutput: ShikiTransformer = {
  name: 'duxt:console-output',
  code() {
    if (this.options.lang !== 'console') return;
    const session = consoleSession(this.source);
    if (!session) return;
    for (const index of session.output) {
      const line = this.lines[index];
      if (line) this.addClassToHast(line, 'duxt-console-output');
    }
  }
};

export default {
  shiki: {
    transformers: [consoleOutput],
    setup: (highlighter: HighlighterCore) =>
      context[key]?.getStore()?.(highlighter)
  }
};
