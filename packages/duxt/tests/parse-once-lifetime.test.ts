import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Nuxt } from '@nuxt/schema';
import type { HighlighterCore } from 'shiki';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  prepareThemeOnce,
  readOnce,
  scanOnce
} from '../build/content/parse-once';

/**
 * The steps that are kept stand in for methods that every build of a process
 * shares, and that a site may replace as well.
 */
type Method = (...input: unknown[]) => unknown;
interface Shared {
  owner: Record<string, Method>;
  name: string;
  start: (nuxt: Nuxt) => unknown;
  /** The input of each call is equal, and never the same object. */
  call: () => unknown;
}

class Grammar {
  tokenizeLine(line: string) {
    return { line };
  }
}

const content = createRequire(
  createRequire(import.meta.url).resolve('@nuxt/content')
);

const methods: Record<string, () => Promise<Shared>> = {
  async 'a prepared theme'() {
    const mdc = createRequire(content.resolve('@nuxtjs/mdc'));
    const { Theme } = await import(
      /* @vite-ignore */ pathToFileURL(mdc.resolve('@shikijs/core/textmate'))
        .href
    );
    return {
      owner: Theme,
      name: 'createFromRawTheme',
      start: prepareThemeOnce,
      call: () => Theme.createFromRawTheme({ name: 'plain', settings: [] })
    };
  },
  async 'a scanned line'() {
    const grammar = new Grammar();
    const highlighter = {
      getLoadedLanguages: () => ['plain'],
      getLanguage: () => grammar
    } as unknown as HighlighterCore;
    return {
      owner: grammar as unknown as Shared['owner'],
      name: 'tokenizeLine',
      start: (nuxt) => scanOnce(nuxt, highlighter),
      call: () => grammar.tokenizeLine('a line')
    };
  }
};

/** A build as far as its hooks go. */
function build(options = {}) {
  const hooks: Record<string, ((...input: unknown[]) => unknown)[]> = {};
  const nuxt = {
    options,
    hook: (name: string, run: () => unknown) => (hooks[name] ??= []).push(run)
  } as unknown as Nuxt;
  const reach = async (name: string, ...input: unknown[]) => {
    for (const run of hooks[name] ?? []) await run(...input);
  };
  return { nuxt, reach };
}

describe.each(Object.entries(methods))('%s', (_what, shared) => {
  let owner: Shared['owner'];
  let name: string;
  let start: Shared['start'];
  let call: Shared['call'];
  let before: PropertyDescriptor | undefined;
  const own = () => Object.getOwnPropertyDescriptor(owner, name);
  const kept = () => call() === call();

  beforeEach(async () => {
    ({ owner, name, start, call } = await shared());
    before = own();
  });
  afterEach(() => {
    if (before) Object.defineProperty(owner, name, before);
  });

  it.each([
    ['one build', 'a, a ready, a close'],
    ['two in turn', 'a, a ready, a close, b, b ready, b close'],
    ['the later one done first', 'a, b, b ready, b close, a ready, a close'],
    ['the earlier one done first', 'a, b, a ready, a close, b ready, b close'],
    ['one closed during the next', 'a, a ready, b, a close, b ready, b close'],
    ['one that starts it twice', 'a, a, a ready, a close'],
    ['one whose start fails', 'a, a close']
  ])('is kept while a build needs it: %s', async (_case, steps) => {
    const builds = { a: build(), b: build() };
    const active = new Set<string>();
    for (const step of steps.split(', ')) {
      const [which, hook] = step.split(' ') as ['a' | 'b', string?];
      if (hook) {
        active.delete(which);
        await builds[which].reach(hook);
      } else {
        active.add(which);
        await start(builds[which].nuxt);
      }
      expect(kept(), step).toBe(active.size > 0);
      if (!active.size) expect(own(), step).toEqual(before);
    }
  });

  it.each([
    ['before', 'site, start, ready, close'],
    ['during', 'start, site, ready, close'],
    ['after', 'start, ready, site, close']
  ])('leaves a method that a site put there %s', async (_when, steps) => {
    const { nuxt, reach } = build();
    let site: Method | undefined;
    for (const step of steps.split(', ')) {
      if (step === 'start') await start(nuxt);
      else if (step !== 'site') await reach(step);
      else {
        const method = owner[name]!;
        site = function (this: unknown, ...input) {
          return method.apply(this, input);
        };
        owner[name] = site;
      }
    }
    expect(owner[name]).toBe(site);
    expect(kept()).toBe(false);
    delete owner[name];
  });
});

it.each([
  ['ready', false],
  ['ready', true],
  ['close', false],
  ['close', true]
] as const)(
  'reads the text again after %s (keep the processor: %s)',
  async (hook, keep) => {
    const { createParseProcessor } = await import(
      /* @vite-ignore */ pathToFileURL(
        join(dirname(content.resolve('@nuxtjs/mdc')), 'runtime/index.js')
      ).href
    );
    let reads = 0;
    interface Processor {
      parser: (...input: unknown[]) => unknown;
    }
    const count = Object.assign(
      function (this: Processor) {
        const { parser } = this;
        this.parser = (...input) => {
          reads++;
          return parser(...input);
        };
      },
      { textOnly: true }
    );
    const { nuxt, reach } = build();
    readOnce(nuxt);
    const markdown: { configs?: object[] } = {};
    let processor: { parse: (text: string) => unknown } | undefined;
    const read = async () => {
      if (!keep || !processor) {
        await reach('content:file:beforeParse', {
          parserOptions: { markdown }
        });
        processor = await createParseProcessor({
          configs: markdown.configs,
          remark: { plugins: { count: { instance: count } } }
        });
      }
      processor!.parse('# Text');
      return reads;
    };
    expect([await read(), await read(), await read()]).toEqual([1, 1, 1]);
    await reach(hook);
    expect([await read(), await read()]).toEqual([2, 3]);
  }
);
