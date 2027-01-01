import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('#build/duxt-code-themes.mjs', () => ({
  load: () => [
    import('shiki/themes/github-light.mjs'),
    import('shiki/themes/github-dark.mjs')
  ],
  names: { light: 'github-light', dark: 'github-dark' }
}));
vi.mock('#build/duxt-grammars.mjs', () => ({
  grammars: {
    bash: () => import('shiki/langs/bash.mjs'),
    json: () => import('shiki/langs/json.mjs')
  }
}));

/** The clock Shiki reads, and how long the next patterns take to compile. */
const clock = vi.hoisted(() => ({ now: 0, look: 0, compile: [] as number[] }));

vi.mock('shiki/engine/javascript', async (original) => {
  const { createJavaScriptRegexEngine } =
    await original<typeof import('shiki/engine/javascript')>();
  return {
    createJavaScriptRegexEngine() {
      const engine = createJavaScriptRegexEngine();
      const { createScanner } = engine;
      engine.createScanner = (...patterns) => {
        clock.now += clock.compile.shift() ?? 0;
        return createScanner.apply(engine, patterns);
      };
      return engine;
    }
  };
});

/** Every line Shiki was given, after its language. */
const lines = vi.hoisted(() => [] as string[]);

vi.mock('shiki/core', async (original) => {
  const core = await original<typeof import('shiki/core')>();
  return {
    ...core,
    async createHighlighterCore(
      options: Parameters<typeof core.createHighlighterCore>[0]
    ) {
      const highlighter = await core.createHighlighterCore(options);
      const { codeToHtml } = highlighter;
      highlighter.codeToHtml = (code, options) => {
        lines.push(`${options.lang}: ${code}`);
        return codeToHtml(code, options);
      };
      return highlighter;
    }
  };
});

const command = 'pnpm run generate';

let highlightCode: typeof import('../app/utils/code-highlight').highlightCode;

beforeEach(async () => {
  vi.resetModules();
  Object.assign(clock, { now: 0, look: 0, compile: [] });
  lines.length = 0;
  vi.spyOn(Date, 'now').mockImplementation(() => (clock.now += clock.look));
  ({ highlightCode } = await import('../app/utils/code-highlight'));
});
afterEach(() => {
  vi.restoreAllMocks();
});

it('colours the first code of a language whose grammar takes long to compile', async () => {
  clock.compile = [600];
  const bash = await highlightCode(command);

  expect(clock.now).toBe(600);
  expect(bash).toContain('>pnpm</span>');
  expect(bash).toContain('> generate</span>');
  expect(bash).not.toContain('duxt');

  // Every language has a grammar of its own.
  clock.compile = [600];
  const json = await highlightCode('{ "a": true }', 'json');

  expect(clock.now).toBe(1200);
  expect(json).toContain('>true</span>');
});

it("keeps Shiki's time limit for the code itself", async () => {
  await highlightCode(command);
  clock.look = 600;

  expect(await highlightCode(command)).toContain(`>${command}</span>`);
});

it('adds one line for each language, also when the first calls come together', async () => {
  await Promise.all([
    highlightCode('a'),
    highlightCode('b'),
    highlightCode('1', 'json')
  ]);
  await highlightCode('c');

  expect(lines.toSorted()).toEqual([
    'bash: a',
    'bash: b',
    'bash: c',
    'bash: echo duxt',
    'json: 1',
    'json: echo duxt'
  ]);
});

it('keeps no name of a language without a grammar', async () => {
  for (const _ of [1, 2])
    await expect(highlightCode('a', 'nothing')).rejects.toThrow('nothing');

  expect(lines).toEqual(['nothing: echo duxt', 'nothing: echo duxt']);
});
