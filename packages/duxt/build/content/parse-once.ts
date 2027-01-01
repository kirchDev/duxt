import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { deserialize, serialize } from 'node:v8';
import type { Nuxt } from '@nuxt/schema';
import type { HighlighterCore } from 'shiki';

/*
 * The long steps of a parse, each done once for the same input.
 *
 * Every version is a collection of its own, and most pages do not change
 * between two releases, yet Content parses every copy anew. More than half of
 * that time goes into reading Markdown, scanning lines of code and preparing
 * themes. These are library functions that see nothing of the page around
 * their input, so their results are kept. All the rest runs for every page as
 * before: every hook, plugin and transformer, on a result of its own.
 */

/** Before the rest of the build, which needs the memory, or a failed start. */
function release(nuxt: Nuxt, end: () => void) {
  nuxt.hook('ready', end);
  nuxt.hook('close', end);
}

/** On a method that stood in for another: puts back what was there before. */
const undo = Symbol.for('duxt.undo');
type Method = ((...input: never[]) => unknown) & { [undo]?: () => void };

/**
 * Stand in for a method of a library, which belongs to the whole process.
 *
 * Builds may overlap, and a site may have put a method there as well, before or
 * after. So only what is on top and done with is taken away. Below another
 * method this one hands every call on.
 *
 * @returns Ends it. To be called again does no harm.
 */
function standIn<Owner extends Record<Name, Method>, Name extends keyof Owner>(
  owner: Owner,
  name: Name,
  keeping: (original: Owner[Name]) => Owner[Name]
) {
  const before = Object.getOwnPropertyDescriptor(owner, name);
  const original = owner[name];
  let current = keeping(original);
  const method = function (this: unknown, ...input: never[]) {
    return current.apply(this, input);
  } as Owner[Name];
  owner[name] = method;

  return () => {
    current = original;
    method[undo] = () => {
      if (before) Object.defineProperty(owner, name, before);
      else delete (owner as Partial<typeof owner>)[name];
    };
    while (owner[name][undo]) owner[name][undo]();
  };
}

/** The copies that Content parses with, should the site have others as well. */
function contentModules() {
  const layer = createRequire(import.meta.url);
  const content = createRequire(layer.resolve('@nuxt/content'));
  const mdc = createRequire(content.resolve('@nuxtjs/mdc'));
  const load = (path: string) => import(pathToFileURL(path).href);
  return { content, mdc, load };
}

async function textmate(): Promise<Partial<typeof import('shiki/textmate')>> {
  try {
    const { mdc, load } = contentModules();
    return await load(mdc.resolve('@shikijs/core/textmate'));
  } catch {
    return {};
  }
}

/**
 * Prepare a theme once.
 *
 * Shiki knows a theme again by its name or by an object of its own making.
 * Content hands it the plain theme, so it sorts all the rules for every block.
 * The whole theme is the key, because a hook may change a colour in place.
 */
export async function prepareThemeOnce(nuxt: Nuxt) {
  const { Theme } = await textmate();
  // An update of Shiki may move it. Then themes are prepared as before.
  if (!Theme?.createFromRawTheme) return;
  const end = standIn(Theme, 'createFromRawTheme', (prepare) => {
    const themes = new Map<string, ReturnType<typeof prepare>>();
    return function (this: typeof Theme, ...input) {
      let key: string;
      try {
        key = JSON.stringify(input);
      } catch {
        // More than data, such as a theme that holds itself. Shiki takes it.
        return prepare.apply(this, input);
      }
      let theme = themes.get(key);
      if (!theme) themes.set(key, (theme = prepare.apply(this, input)));
      return theme;
    };
  });
  release(nuxt, end);
}

/**
 * Scan a line of code once.
 *
 * A scan depends on the line and on the state the line before it ended in, and
 * hands out the state for the next one. The same block goes through the same
 * states again. Shiki makes new grammars when it loads a language later on.
 * Those scan as they always did.
 */
export function scanOnce(nuxt: Nuxt, highlighter: HighlighterCore) {
  // Several names stand for one grammar, and one that a site made up for none.
  const grammars = new Set(
    highlighter.getLoadedLanguages().flatMap((name) => {
      try {
        return highlighter.getLanguage(name);
      } catch {
        return [];
      }
    })
  );
  const ends = Array.from(grammars, (grammar) => {
    const { themeProvider } = grammar as unknown as {
      themeProvider?: { getColorMap?(): string[] };
    };
    return standIn(grammar, 'tokenizeLine', (scan) => {
      const states = new Map<unknown, Map<string, ReturnType<typeof scan>>>();
      return (line, state, limit) => {
        let lines = states.get(state);
        if (!lines) states.set(state, (lines = new Map()));
        // Shiki colours the tokens later, but a state carries colours already,
        // for a transformer that goes on from the end of a block.
        const key = `${themeProvider?.getColorMap?.()}\n${line}`;
        const known = lines.get(key);
        if (known) return known;
        const result = scan.call(grammar, line, state, limit);
        // Out of time: the rest of the line stays plain, and only on this page.
        if (!result.stoppedEarly) lines.set(key, result);
        return result;
      };
    });
  });
  // Content keeps the highlighter.
  release(nuxt, () => {
    for (const end of ends) end();
  });
}

type Plugin = ((...options: unknown[]) => unknown) & {
  /** Somebody vouches that it reads Markdown by nothing but the text. */
  textOnly?: boolean;
};
interface Processor {
  /** Private to unified. Without it every page is read as before. */
  attachers?: [plugin: Plugin, ...options: unknown[]][];
  parser: (text: string, file: unknown) => object;
  data: () => object;
  use: (plugin: Plugin) => Processor;
}

/** The plugins Content and MDC read Markdown with if a site names none. */
async function builtIn() {
  const { content, mdc, load } = contentModules();
  const [{ createParseProcessor }, { default: emoji }, { default: toHtml }] =
    await Promise.all([
      load(join(dirname(content.resolve('@nuxtjs/mdc')), 'runtime/index.js')),
      load(content.resolve('remark-emoji')),
      load(mdc.resolve('remark-rehype'))
    ]);
  const { attachers = [] }: Processor = await createParseProcessor();
  return { toHtml, plugins: [...attachers.map(([plugin]) => plugin), emoji] };
}

/** The same down to its functions, and out of reach of a later change. */
function detach(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(detach);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, part]) => [key, detach(part)])
  );
}

/** Nothing for a tree that would lose some of itself, such as a function. */
function copyOf(tree: object) {
  try {
    const copy = serialize(tree);
    return isDeepStrictEqual(deserialize(copy), tree) ? copy : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Read a Markdown text into its syntax tree once.
 *
 * ONLY WITH PLUGINS THAT ARE KNOWN TO READ THE TEXT ALONE: the ones above, and
 * those of duxt that say so. A plugin is free to replace the parser or to add
 * syntax to it, and may look at the file's path for that. So one that nobody
 * vouched for, or an option, leaves the page to MDC. What counts is the list
 * of the processor that reads the page, whoever put a plugin there.
 */
export function readOnce(nuxt: Nuxt) {
  let trees: Map<string, Buffer> | undefined = new Map();
  release(nuxt, () => {
    trees = undefined;
  });

  let toHtml: Plugin | undefined;
  const known: Plugin[] = [first];
  // An update of MDC may move them. Then every page is read as before.
  let loading: Promise<unknown> | undefined;
  const load = async () => {
    const own = await builtIn();
    toHtml = own.toHtml;
    known.push(...own.plugins);
  };

  /** Processors that nobody had touched before their first plugin. */
  const untouched = new WeakSet<Processor>();
  function first(this: Processor) {
    if (!Object.keys(this.data()).length) untouched.add(this);
  }
  function last(this: Processor) {
    if (!trees) return;
    const attachers = this.attachers ?? [];
    const end = attachers.findIndex(([plugin]) => plugin === last);
    const plugins = attachers.slice(0, end).map(([plugin, ...options]) => {
      if (plugin.textOnly && !known.includes(plugin)) known.push(plugin);
      const plain = options.every((value) =>
        isDeepStrictEqual(value ?? {}, {})
      );
      // This one gets the finished tree, and MDC always gives it options.
      return plain || plugin === toHtml ? known.indexOf(plugin) : -1;
    });
    if (end < 0 || !untouched.has(this) || plugins.includes(-1)) return;

    const { parser } = this;
    const syntax = detach(this.data());
    this.parser = (text, file) => {
      // A processor can outlive the build or have its syntax changed by a later plugin.
      if (!trees || !isDeepStrictEqual(this.data(), syntax))
        return parser(text, file);
      const key = `${plugins}\n${text}`;
      const kept = trees.get(key);
      if (kept) return deserialize(kept);
      const tree = parser(text, file);
      const copy = copyOf(tree);
      if (copy) trees.set(key, copy);
      return tree;
    };
  }

  const config = {
    unified: {
      pre: (processor: Processor) => processor.use(first),
      rehype: (processor: Processor) => processor.use(last)
    }
  };
  nuxt.hook('content:file:beforeParse', async ({ parserOptions }) => {
    if (!trees) return;
    await (loading ??= load().catch(() => {}));
    const markdown = parserOptions?.markdown as
      | { configs?: unknown[] }
      | undefined;
    if (!markdown || markdown.configs?.includes(config)) return;
    markdown.configs = [config, ...(markdown.configs ?? [])];
  });
}
