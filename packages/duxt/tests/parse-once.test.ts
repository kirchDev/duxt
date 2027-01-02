import { spawn, type ChildProcess } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * Content's own parser on small sites of several versions, set up as a deploy
 * sets it up, once without the steps that are kept and once with them. The rows
 * it stores have to be the same, whatever the site brings along. What they cost
 * is counted in the libraries that do the work.
 */
const layer = fileURLToPath(new URL('..', import.meta.url));
const root = mkdtempSync(join(layer, '.parse-once-test-'));
// A package manager links the layer, so its files have two paths.
const linked = join(root, 'layer');
symlinkSync(layer, linked);

// A site that hangs is killed before its test gives up, and none outlives the
// file. Not asked to stop: an endless loop would never hear it. One test waits
// for two processes.
const limit = 120_000;
vi.setConfig({ testTimeout: 2 * limit + 10_000, hookTimeout: limit + 10_000 });
const running = new Set<ChildProcess>();
afterAll(() => {
  for (const child of running) child.kill('SIGKILL');
  rmSync(root, { recursive: true, force: true });
});

interface Run {
  /** Every table of the database Content wrote, checksums included. */
  rows: Record<string, { id: string; value: string }[]>;
  /** Pages that went through the Markdown plugins. */
  parses: number;
  /** Code that went through the highlighter. */
  highlights: string[];
  /** Texts that remark read, and lines that a grammar scanned. */
  texts: number;
  lines: number;
  /** Themes whose rules were sorted, one of them for the new highlighter. */
  themes: number;
  /** The most configs for MDC that a page was given. */
  configs: number;
  /** Pages the hooks around the parse saw. */
  hooks: string[];
  /** What Content said, such as which page it skips. */
  warnings: string[];
  /** What the rest of the build finds, or the next one in the same process. */
  left: {
    failed: boolean;
    transformers?: string[];
    highlighter: string;
    callHook: boolean;
    grammars: boolean;
    themes: string;
  };
}

const runner = `
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { loadNuxt } from 'nuxt/kit';

const runs = [];
// Counted in the libraries, behind everything that a site can reach.
const places = [
  [
    '/mdc/dist/runtime/highlighter/shiki.js',
    'const highlighter = async (code, _lang, theme, options = {}) => {',
    'await globalThis.run.highlight(code);'
  ],
  ['/remark-parse/lib/index.js', 'function parser(doc) {', 'globalThis.run.texts++;'],
  [
    '/vscode-textmate/dist/index.js',
    'tokenizeLine(lineText, prevState, timeLimit = 0) {',
    'globalThis.run.lines++;'
  ],
  [
    '/vscode-textmate/dist/index.js',
    'static createFromRawTheme(source, colorMap) {',
    'globalThis.run.themes++; globalThis.Theme = this;'
  ],
  // Content keeps one highlighter for every site of a process.
  [
    '/content/dist/module.mjs',
    'let highlightPlugin;',
    'globalThis.forget = () => { highlightPlugin = highlightPluginPromise = undefined; };'
  ],
  ...JSON.parse(process.argv[3])
];
registerHooks({
  load(url, context, next) {
    const loaded = next(url, context);
    for (const [path, start, added] of places) {
      if (!url.endsWith(path)) continue;
      const source = Buffer.from(loaded.source).toString();
      if (!source.includes(start)) throw new Error('Nothing to change in ' + url);
      loaded.source = source.replaceAll(start, start + added);
    }
    return loaded;
  }
});
// Shiki leaves the rest of a line plain after half a second on the clock, and a
// busy machine may stop this process for longer. So the clock stands still, and
// only moves on where a test stops the machine: right after the next look at it.
let now = Date.now();
let stop = 0;
Date.now = () => {
  const seen = now;
  now += stop;
  stop = 0;
  globalThis.run?.look?.();
  return seen;
};
// Content skips a page that fails to parse, and only warns.
process.stderr.write = (text) => globalThis.run.warnings.push(text) > 0;
// The plugin as Content made it, with a theme of its own. Shiki has one object
// for a theme in every site of the process, and a site may change all of it.
let plugin;
for (const [site, mode, sameHighlighter] of JSON.parse(process.argv[2])) {
  if (!sameHighlighter) {
    globalThis.forget?.();
    globalThis.shiki?.dispose();
    globalThis.shiki = plugin = undefined;
  }
  const run = globalThis.run = {
    mode, parses: 0, texts: 0, lines: 0, themes: 0, configs: 0, highlights: [], hooks: [], warnings: [], held: {},
    // Waits for somebody who calls it, and only the first time.
    hold: (name) => name in run.held || new Promise((resolve) => { run.held[name] = resolve; }),
    async highlight(code) {
      if (code) run.highlights.push(code);
      // Only for the first copy, while Shiki is at the first line of it.
      if (run.highlights.indexOf(code) === run.highlights.length - 1)
        stop = Number(/^stop\\((\\d+)\\)/.exec(code)?.[1] ?? 0);
      if (code.startsWith('hold()')) await run.hold('block');
    }
  };
  const filename = site + '/.data/' + mode + '.sqlite';
  const nuxt = await loadNuxt({
    cwd: site,
    dev: false,
    ready: false,
    overrides: {
      logLevel: 'silent',
      telemetry: false,
      buildDir: site + '/.nuxt-' + mode,
      content: { _localDatabase: { type: 'sqlite', filename } }
    }
  });
  const { callHook } = nuxt;
  nuxt.hook('content:file:beforeParse', ({ parserOptions }) => {
    if (!parserOptions) return;
    globalThis.highlight = parserOptions.markdown.rehypePlugins.highlight;
    run.configs = Math.max(run.configs, parserOptions.markdown.configs?.length ?? 0);
    if (plugin) return;
    plugin = copyOf(globalThis.highlight);
    Object.assign(globalThis.highlight, copyOf(plugin));
  });
  const failed = await nuxt.ready().then(() => false, () => true);
  if (failed) await nuxt.close();
  const { highlight, shiki } = globalThis;
  run.left = {
    failed,
    transformers: nuxt.options.content.build.transformers,
    highlighter: String(highlight.options.highlighter),
    callHook: nuxt.callHook === callHook,
    grammars: !!shiki?.getLoadedLanguages().some(covered),
    themes: String(globalThis.Theme.createFromRawTheme)
  };
  Object.assign(highlight, copyOf(plugin));
  if (!failed) await nuxt.close();

  const database = new DatabaseSync(filename, { readOnly: true });
  const tables = database.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
  run.rows = Object.fromEntries(tables.map(({ name }) => [
    name, database.prepare('SELECT * FROM "' + name + '" ORDER BY id').all()
  ]));
  database.close();
  runs.push(run);
}
function covered(name) {
  try {
    return Object.hasOwn(globalThis.shiki.getLanguage(name), 'tokenizeLine');
  } catch {
    return false;
  }
}
function copyOf({ instance, options: { highlighter, theme } }) {
  return { instance, options: { highlighter, theme: structuredClone(theme) } };
}
process.stdout.write('RUNS ' + JSON.stringify(runs) + '\\n', () => process.exit());
`;

interface Site {
  pages: Record<string, string>;
  files?: Record<string, string>;
  versions?: number;
  /** How a version from memory hands out the text of a page, as source. */
  memory?: Record<string, string>;
  /** Further options of `content.build`, as source. */
  build?: string;
  /** Further options of `content.build.markdown`, as source. */
  markdown?: string;
  /** Further options of its `highlight`, as source. */
  highlight?: string;
  /** Whether an earlier build of the process leaves it the highlighter. */
  sameHighlighter?: boolean;
  /** Further Markdown plugins, as source. */
  remark?: string;
  rehype?: string;
}

function write(
  name: string,
  {
    pages,
    files = {},
    versions = 3,
    memory = {},
    build = '',
    markdown = '',
    highlight = '',
    remark = '',
    rehype = ''
  }: Site
) {
  const site = join(root, name.replaceAll(' ', '-'));
  const collections = [
    ...new Set(Object.keys(pages).map((path) => path.split('/')[0]!))
  ];
  const all = {
    'package.json': '{"type":"module"}',
    'run.mjs': runner,
    // Counts the pages it is given, and fails on one that asks for it.
    'count.mjs': `export default Object.assign(() => (tree) => {
      globalThis.run.parses++;
      if (JSON.stringify(tree).includes('%fail%')) throw new Error('cannot parse');
    }, { textOnly: true });`,
    'deploy.ts': `
      import { setupHighlight } from ${JSON.stringify(join(linked, 'build/content/highlight'))};
      import { readOnce } from ${JSON.stringify(join(linked, 'build/content/parse-once'))};
      export default (_, nuxt) => {
        const { mode } = globalThis.run;
        nuxt.hook('mdc:configSources', (paths) => {
          paths.push(import.meta.dirname + '/' + mode + '.mjs');
        });
        if (mode === 'with') {
          readOnce(nuxt);
          setupHighlight(nuxt);
          // Content stores a hash of these options with every row.
        } else nuxt.options.content.build.markdown.duxtLanguages = 2;
      };`,
    'with.mjs': `export default { shiki: { setup(highlighter) { globalThis.shiki = highlighter; } } };`,
    // All that a deploy does without the two steps: it loads the grammars first.
    'without.mjs': `
      import { bundledLanguages } from 'shiki/langs';
      export default { shiki: { setup(highlighter) {
        globalThis.shiki = highlighter;
        return highlighter.loadLanguage(bundledLanguages.ts, bundledLanguages.md);
      } } };`,
    'site.ts': 'export default () => {};',
    'content.config.ts': `
      import { defineCollection, defineCollectionSource, defineContentConfig } from '@nuxt/content';
      const pages = ${JSON.stringify(pages)};
      const memory = {${Object.entries(memory).map(([name, getItem]) => `${name}: ${getItem}`)}};
      export default defineContentConfig({
        collections: Object.fromEntries(${JSON.stringify(collections)}.map((name) => [
          name,
          defineCollection({
            type: name === 'data' ? 'data' : 'page',
            source: memory[name]
              ? defineCollectionSource({
                  getKeys: async () => Object.keys(pages).filter((key) => key.startsWith(name)),
                  getItem: memory[name]
                })
              : { include: '**/*', cwd: import.meta.dirname + '/content/' + name, prefix: '/' + name }
          })
        ]))
      });`,
    'nuxt.config.ts': `
      export default defineNuxtConfig({
        modules: ['./deploy.ts', './site.ts', '@nuxt/content'],
        appConfig: { duxt: { resolvedSources: Array.from({ length: ${versions} }, (_, index) => ({ version: 'v' + index })) } },
        content: {
          experimental: { sqliteConnector: 'native' },
          build: {
            ${build}
            markdown: {
              ${markdown}
              highlight: { langs: ['ts', 'md'], ${highlight} },
              remarkPlugins: {
                [import.meta.dirname + '/count.mjs']: {},
                ${remark}
              },
              rehypePlugins: { ${rehype} }
            }
          }
        }
      });`,
    ...files,
    ...Object.fromEntries(
      Object.entries(pages).map(([path, text]) => [`content/${path}`, text])
    )
  };
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(dirname(join(site, path)), { recursive: true });
    writeFileSync(join(site, path), text);
  }
  return site;
}

type Load = [site: string, mode: 'with' | 'without', sameHighlighter?: boolean];
/** A file of a library, and what an update of it may put behind some code. */
type Update = [path: string, code: string, added: string];
/** Load sites one after the other, each with a highlighter of its own. */
async function load(loads: [Load, ...Load[]], updates: Update[] = []) {
  const [[cwd]] = loads;
  const child = spawn(
    process.execPath,
    [join(cwd, 'run.mjs'), JSON.stringify(loads), JSON.stringify(updates)],
    {
      cwd,
      env: { ...process.env, NODE_ENV: 'production' },
      timeout: limit,
      killSignal: 'SIGKILL'
    }
  );
  running.add(child);
  let output = '';
  for (const stream of [child.stdout, child.stderr])
    // An emoji may arrive in two chunks, and half of one is no character.
    stream
      .setEncoding('utf8')
      .on('data', (text: string) => void (output += text));
  const ending = await new Promise((resolve) =>
    child.on('close', (code, signal) => resolve(signal ?? code))
  );
  running.delete(child);
  const runs = output.split('\n').find((line) => line.startsWith('RUNS '));
  if (!runs) throw new Error(`No result, ended with ${ending}: ${output}`);
  return JSON.parse(runs.slice('RUNS '.length)) as [Run, ...Run[]];
}

const same = `---
id: authored
updated: 2026-01-02
---

# Same page

Text :smile: with $a^2$, a [link](./other.md) and \`code\`{lang="ts"}.

\`\`\`ts [file.ts] {1}
const a = 1;
\`\`\`

\`\`\`ts
// A comment has a colour of its own.
\`\`\`
`;

// Each of them waits for a process of its own.
describe.concurrent('a deploy of several versions', () => {
  it('stores the rows Content stores, for the work of the first copy', async () => {
    // Shiki highlights a fence inside a fence once it knows that language.
    const nested = `# Nested

\`\`\`\`md
\`\`\`bash
echo "nested"
\`\`\`
\`\`\`\`
`;
    const site = write('plain', {
      versions: 5,
      pages: {
        'v1/same.md': same,
        'v1/nested.md': nested,
        'v2/same.md': same,
        'v2/nested.md': nested,
        // Bash loads, and the late page is highlighted before it is there.
        'v3/bash.md': '# Bash\n\n```bash\nhold()\n```\n',
        'v3/late.md': nested,
        // Read no more, but scanned again, now that Shiki knows Bash.
        'v4/same.md': same,
        'v4/nested.md': nested,
        // The same again, except for what the page or a hook changed.
        'v5/same.md': same,
        'v5/nested.md': nested,
        'v5/folder/copy.md': same,
        'v5/hooked.md': same.replace('Same page', 'Same %page%'),
        'v5/option.md': same,
        'v5/plugin.md': same,
        // The new block comes first, and so do its styles.
        'v5/changed.md': same.replace('const a', 'const changed'),
        // Content reads Markdown here as well, and hooks see the extension.
        'v5/other.mdx': same,
        // No pages, so Content does not take a title out of the heading.
        'v5/untitled.md': same,
        'data/same.md': same,
        // Fails for every version, and Content says so for every one.
        'v2/broken.md': '# %fail%\n',
        'v4/broken.md': '# %fail%\n',
        'v5/broken.md': '# %fail%\n'
      },
      files: {
        'site.ts': `
        import { setupMarkdownMath } from ${JSON.stringify(join(layer, 'build/math/setup-math.ts'))};
        const nothing = Object.assign(() => () => {}, { textOnly: true });
        const shorten = Object.assign(() => (tree) => { tree.children.pop(); }, { textOnly: true });

        export default (_, nuxt) => {
          setupMarkdownMath(nuxt);
          nuxt.hook('content:file:beforeParse', async ({ file }) => {
            // Starts once Bash loads, which then waits for this page.
            while (file.path.endsWith('late.md') && !globalThis.run.held.block)
              await new Promise(setImmediate);
          });
          // Added last, so it is the last one to run.
          nuxt.hook('modules:done', () => {
            nuxt.hook('content:file:beforeParse', (context) => {
              const { file: { collectionType, ...file }, parserOptions } = context;
              const is = (name) => file.path.endsWith(name);
              const { markdown } = parserOptions;
              context.parserOptions = { ...parserOptions, markdown: {
                ...markdown,
                toc: is('option.md') ? false : undefined,
                remarkPlugins: {
                  ...markdown.remarkPlugins,
                  own: { instance: is('plugin.md') ? shorten : nothing }
                }
              } };
              // Content parses the file it gets back, and asks the one it gave
              // whether it is a page.
              if (is('untitled.md')) context.file.collectionType = 'data';
              context.file = { ...file, body: file.body.replace('%page%', 'hooked page') };
            });
          });
          nuxt.hook('content:file:afterParse', ({ file, content }) => {
            if (file.path.endsWith('late.md')) globalThis.run.held.block();
            globalThis.run.hooks.push(file.id + ' ' + file.extension);
            (content.body ?? content.meta.body).value.push(['p', { hooked: file.path }]);
          });
        };`
      }
    });
    // One after the other, because both write to the directory of the site.
    const [without] = await load([[site, 'without']]);
    const [once] = await load([[site, 'with']]);

    expect(once.rows).toEqual(without.rows);
    expect(once.hooks.toSorted()).toEqual(without.hooks.toSorted());
    expect(once.hooks).toHaveLength(18);
    expect(once.warnings.toSorted()).toEqual(without.warnings.toSorted());
    expect(once.warnings).toHaveLength(3);
    expect(once.left).toEqual(without.left);

    // Every plugin and the highlighter still run for every page.
    expect(without.parses).toBe(21);
    expect(once.parses).toBe(21);
    expect(without.highlights).toHaveLength(41);
    expect(once.highlights.toSorted()).toEqual(without.highlights.toSorted());
    expect([without.texts, without.lines]).toEqual([21, 51]);
    expect([once.texts, once.lines]).toEqual([7, 14]);
    // All pages of a collection have one list of configs, which must not grow.
    expect([without.configs, once.configs]).toEqual([0, 2]);
  });

  it('hands out no line that Shiki gave up on', async () => {
    const stopped = (ms: number) => `# Stopped

\`\`\`ts
stop(${ms});
\`\`\`
`;
    const site = write('stopped', {
      pages: {
        'v1/same.md': same,
        'v2/cut.md': stopped(501),
        'v3/cut.md': stopped(501),
        'v4/whole.md': stopped(500),
        'v5/whole.md': stopped(500)
      }
    });
    const [without, once] = await load([
      [site, 'without'],
      [site, 'with']
    ]);
    const body = (id: string) =>
      (
        JSON.parse(
          without.rows._development_cache!.find((row) => row.id === id)!.value
        ) as { body: unknown }
      ).body;

    // Shiki itself gives up after 500 ms and not before, in the first copy alone.
    expect(body('v2/v2/cut.md')).not.toEqual(body('v3/v3/cut.md'));
    expect(body('v4/v4/whole.md')).toEqual(body('v5/v5/whole.md'));

    expect(once!.rows).toEqual(without.rows);
    expect([without.texts, without.lines]).toEqual([5, 7]);
    // Scanned twice: the line it gave up on, and only that one.
    expect([once!.texts, once!.lines]).toEqual([3, 6]);
  });

  it('leaves nothing behind when the start fails', async () => {
    const site = write('failed', {
      pages: { 'v1/same.md': same, 'v2/same.md': same, 'v3/same.md': same },
      files: {
        'site.ts': `export default (_, nuxt) => {
        nuxt.hook('ready', () => { throw new Error('no start'); });
      };`
      }
    });
    const [without, once] = await load([
      [site, 'without'],
      [site, 'with']
    ]);

    expect(without.left.failed).toBe(true);
    expect(once!.left).toEqual(without.left);
    expect([once!.texts, once!.lines]).toEqual([1, 3]);
  });

  it.each<[string, Update, work: number[]]>([
    [
      'MDC that no longer lists its plugins',
      ['/mdc/dist/runtime/index.js', 'createParseProcessor', ' as moved'],
      [3, 3, 3]
    ],
    [
      'unified that keeps its plugins elsewhere',
      ['/unified/lib/index.js', 'this.attachers', 'Elsewhere'],
      [3, 3, 3]
    ],
    [
      'Shiki that prepares its themes elsewhere',
      ['/@shikijs/core/dist/textmate.mjs', 'export *', ' as moved'],
      [1, 3, 19]
    ]
  ])('leaves the work to Content after an update of %s', async (...row) => {
    const [name, update, work] = row;
    const site = write(name, {
      pages: { 'v1/same.md': same, 'v2/same.md': same, 'v3/same.md': same }
    });
    const [without, once] = await load(
      [
        [site, 'without'],
        [site, 'with']
      ],
      [update]
    );

    expect(once!.rows).toEqual(without.rows);
    expect(once!.warnings).toEqual(without.warnings);
    expect([without.texts, without.lines, without.themes]).toEqual([3, 9, 19]);
    expect([once!.texts, once!.lines, once!.themes]).toEqual(work);
  });
});

describe('a site with something that may not depend on the text alone', () => {
  const copies = (text: (version: number) => string) =>
    Object.fromEntries(
      [1, 2, 3, 4, 5].map((version) => [`v${version}/same.md`, text(version)])
    );
  // Most hooks act on the last two copies.
  const pages = copies(() => same);
  const site = (setup: string) => ({
    'site.ts': `import { createRequire } from 'node:module';
    export default (_, nuxt) => {
      const { run } = globalThis;
      // Waits for a page that shares this turn of the event loop.
      const soon = async (ready) => {
        for (let step = 0; step < 9999 && !ready(); step++) await null;
      };
      ${setup}
    };`
  });
  const hook = (listener: string, setup = '') =>
    site(`${setup}
      nuxt.hook('content:file:beforeParse', async (context) => {
        const { file, parserOptions } = context;
        const { highlight } = parserOptions.markdown.rehypePlugins;
        const late = /^v[45]/.test(file.id);
        ${listener}
      });`);
  const writePath = `() => (tree, file) => {
    tree.children.push({ type: 'paragraph', children: [{ type: 'text', value: file.path }] });
  }`;
  const countCalls = `
    let calls = 0;
    const count = (highlighter) => async (...args) => {
      const result = await highlighter(...args);
      return { ...result, className: result.className + ' call-' + ++calls };
    };`;
  const ownTransformer = `export default {
    name: 'own', extensions: ['.md'],
    transform: (page) => ({ ...page, description: page.id })
  };`;
  const noTheme = `highlight.options.theme.default = 'none';`;
  const noCode = (extensions: string) =>
    `${extensions}.push({ disable: { null: ['codeText'] } });`;
  const held = '# Held\n\n```ts\nhold();\n```\n';
  // A plugin with an option that may change before the plugin gets to it.
  const ownOptions = (before: string, after = '') => `
    const own = {
      options: { text: 'as it was' },
      instance: (options) => async (tree) => {
        const [{ properties, children: [{ value: title }] }] = tree.children;
        ${before}
        properties.own = options.text;
        ${after}
      }
    };`;
  const addOwn = `parserOptions.markdown.rehypePlugins.own = own;`;
  // Once the known page of the last version is done, the option is another one.
  const overtaken = {
    'v1/same.md': same,
    'v2/same.md': same,
    'v3/same.md': same,
    'v4/same.md': same,
    'v4/late.md': '# Late\n'
  };
  const changeOptions = `
    nuxt.hook('content:file:afterParse', ({ file }) => {
      run.hooks.push(file.id);
      if (file.id === 'v4/v4/same.md') own.options.text = 'changed';
    });`;
  const lateFirst = ownOptions(
    `for (let step = 0; step < (title === 'Late' ? 99 : 999); step++) await null;`
  );

  type Page = Record<'title' | 'description' | 'body', unknown>;
  interface Case extends Site {
    /**
     * The texts that remark still reads, the lines that a grammar still scans,
     * and the themes that are still prepared where a case is about them.
     * Without the module that is every page, and three lines a copy.
     */
    work: [texts: number, lines: number, themes?: number];
    /** Pages with the same text come out the same without the module. */
    alike?: boolean;
  }
  const sites: Record<string, Case> = {
    'nothing of the kind': {
      pages: copies(
        () => `${same}\n\\u0061 [[Other|Link]], café and 日本語 :tada:\n`
      ),
      work: [1, 3, 3],
      alike: true
    },
    'the same line in two languages': {
      pages: copies(() => `${same}\n\`\`\`md\nconst a = 1;\n\`\`\`\n`),
      work: [1, 4],
      alike: true
    },
    'the same line in a comment and out of it': {
      pages: copies(() => `${same}\n\`\`\`ts\n/*\nconst a = 1;\n*/\n\`\`\`\n`),
      work: [1, 6],
      alike: true
    },
    'a Markdown plugin that adds to the tree': {
      pages,
      remark: `[import.meta.dirname + '/own.mjs']: {}`,
      files: {
        'own.mjs': `export default Object.assign(() => (tree) => {
          tree.children.push({ type: 'paragraph', children: [{ type: 'text', value: 'Added' }] });
        }, { textOnly: true });`
      },
      work: [1, 3],
      alike: true
    },
    'a Markdown plugin with an object that reads its own value': {
      pages,
      remark: `[import.meta.dirname + '/own.mjs']: {}`,
      files: {
        'own.mjs': `class Own { type = 'text'; get value() { return 'Own'; } }
        export default Object.assign(function () {
          const { parser } = this;
          this.parser = (...args) => {
            const tree = parser(...args);
            tree.children.push({ type: 'paragraph', children: [new Own()] });
            return tree;
          };
        }, { textOnly: true });`
      },
      work: [5, 3],
      alike: true
    },
    'a Markdown plugin with a function in its tree': {
      pages,
      remark: `[import.meta.dirname + '/own.mjs']: {}`,
      files: {
        'own.mjs': `export default Object.assign(function () {
          const { parser } = this;
          this.parser = (...args) => Object.assign(parser(...args), { own() {} });
        }, { textOnly: true });`
      },
      work: [5, 3],
      alike: true
    },
    'a Markdown plugin that reads the path along with the text': {
      pages,
      remark: `[import.meta.dirname + '/own.mjs']: {}`,
      files: {
        'own.mjs': `export default function () {
          const { parser } = this;
          this.parser = (text, file) => parser(text.replace('Same', file.path), file);
        }`
      },
      work: [5, 3]
    },
    'a Markdown plugin that some pages do without': {
      pages: copies(() => `${same}\n~~Gone~~\n`),
      files: hook(
        `if (late) parserOptions.markdown.remarkPlugins['remark-gfm'] = false;`
      ),
      work: [2, 3]
    },
    'an option for a Markdown plugin of MDC': {
      pages: copies(() => `${same}\n~Gone~\n`),
      files: hook(
        `if (late) parserOptions.markdown.remarkPlugins[gfm] = { options: { singleTilde: false } };`,
        `const from = (path) => createRequire(path).resolve;
        const gfm = from(from(from(import.meta.url)('@nuxt/content'))('@nuxtjs/mdc'))('remark-gfm');`
      ),
      work: [3, 3]
    },
    'a second option for a Markdown plugin': {
      pages,
      markdown: `configs: [{ unified: { remark: (processor) =>
        processor.use(globalThis.run.own, undefined, globalThis.run.late)
      } }],`,
      files: hook(
        'run.late = late || undefined;',
        `run.own = Object.assign(function (_, late) {
          if (late) ${noCode('(this.data().micromarkExtensions ??= [])')}
        }, { textOnly: true });`
      ),
      work: [3, 3]
    },
    'syntax that a plugin behind the Markdown changes': {
      pages,
      files: hook(`if (late) parserOptions.markdown.rehypePlugins.own = {
        instance() { ${noCode('this.data().micromarkExtensions')} }
      };`),
      work: [3, 3]
    },
    'syntax that a plugin behind the Markdown changes in place': {
      pages: copies(() => `${same}\n~~Gone~~\n`),
      files: hook(`if (late) parserOptions.markdown.rehypePlugins.own = {
        instance() {
          for (const { enter } of this.data().fromMarkdownExtensions.flat(9))
            if (enter?.strikethrough) enter.strikethrough = function (token) {
              this.enter({ type: 'emphasis', children: [] }, token);
            };
        }
      };`),
      work: [3, 3]
    },
    'syntax that a site changes before the first plugin': {
      pages,
      files: hook(`const { markdown } = parserOptions;
      if (late) markdown.configs = [{ unified: {
        pre: (processor) => { ${noCode(`(processor.data().micromarkExtensions = [])`)} }
      } }, ...(markdown.configs ?? [])];`),
      work: [3, 3]
    },
    'a Markdown plugin nobody vouched for': {
      pages,
      remark: `[import.meta.dirname + '/path.mjs']: {}`,
      files: { 'path.mjs': `export default ${writePath};` },
      work: [5, 3]
    },
    'an emoji plugin of its own': {
      pages,
      remark: `'remark-emoji': { instance: ${writePath} }`,
      work: [5, 3]
    },
    'a Markdown plugin MDC takes besides the list': {
      pages,
      markdown: `configs: [{ unified: { remark: (processor) => processor.use(${writePath}) } }],`,
      work: [5, 3]
    },
    'a Markdown plugin a hook adds behind Shiki': {
      pages: { ...pages, 'v3/copy.md': same },
      files: hook(`parserOptions.markdown.rehypePlugins.own = {
        instance: () => (tree, file) => {
          const mark = (node) => {
            if (node.tagName === 'span') node.children[0].value += file.path;
            node.children?.forEach(mark);
          };
          mark(tree);
        }
      };`),
      work: [1, 3]
    },
    'plugin options that are others while a page is read': {
      pages: {
        'v1/page.md': '# Page\n',
        'v2/page.md': '# Page\n',
        'v3/page.md': '# Page\n'
      },
      // Not in a hook, so nothing but the options can tell.
      files: hook(
        addOwn,
        `let parsed = 0;
        ${ownOptions(`if (!parsed) options.text = 'changed';`)}
        nuxt.hook('content:file:afterParse', () => {
          parsed++;
          own.options.text = 'as it was';
        });`
      ),
      work: [1, 0]
    },
    'plugin options that the hook of another page changes and changes back': {
      pages: {
        'v1/same.md': same,
        'v2/held.md': '# Held\n',
        'v2/change.md': '# Change\n',
        'v3/held.md': '# Held\n',
        'v4/held.md': '# Held\n'
      },
      memory: {
        // The other page begins while this one is read, and in the same turn.
        v2: `async (key) => {
          const { run } = globalThis;
          await (key.endsWith('held.md') ? new Promise(setImmediate) : run.hold('other'));
          return pages[key];
        }`
      },
      files: hook(
        `${addOwn}
        if (!file.id.endsWith('change.md')) return;
        own.options.text = 'changed';
        run.held.start();
        await soon(() => run.held.end);
        own.options.text = 'as it was';`,
        ownOptions(
          `if (title === 'Held') {
            run.held.other();
            await run.hold('start');
          }`,
          `if (title === 'Held') await run.hold('end');
          if (title === 'Change') run.held.end();`
        )
      ),
      work: [3, 3]
    },
    'plugin options that change for pages that come from memory': {
      pages: overtaken,
      memory: { v4: '(key) => pages[key]' },
      files: hook(addOwn, lateFirst + changeOptions),
      work: [2, 3],
      alike: true
    },
    'plugin options that change for pages that waited for each other': {
      pages: overtaken,
      files: hook(
        `${addOwn}
        if (!file.id.startsWith('v4')) return;
        if (++waiting > 1) goOn();
        await both;`,
        `${lateFirst + changeOptions}
        let goOn, waiting = 0;
        const both = new Promise((resolve) => { goOn = resolve; });`
      ),
      work: [2, 3],
      alike: true
    },
    'plugin options that change for pages whose plugin waits': {
      pages: overtaken,
      memory: {
        // Begins while the plugin waits for the other page.
        v4: `async (key) => {
          if (key.endsWith('late.md')) await new Promise(setImmediate);
          return pages[key];
        }`
      },
      files: hook(
        addOwn,
        ownOptions(`if (title !== 'Late')
          do await new Promise(setImmediate); while (run.hooks.length === 3);`) +
          changeOptions
      ),
      work: [2, 3],
      alike: true
    },
    'a page with a function in it': {
      pages,
      rehype: `[import.meta.dirname + '/own.mjs']: {}`,
      files: {
        'own.mjs': `export default () => (tree) => {
          tree.children[0].properties.own = () => {};
        };`
      },
      work: [1, 3],
      alike: true
    },
    'a page with an object that writes itself': {
      pages,
      rehype: `[import.meta.dirname + '/own.mjs']: {}`,
      files: {
        'own.mjs': `class Own { toJSON() { return 'written'; } }
        export default () => (tree) => {
          tree.children[0].properties.own = new Own();
        };`
      },
      work: [1, 3],
      alike: true
    },
    'a hook that takes the options away': {
      pages,
      files: hook(
        `if (file.id.startsWith('v4')) context.parserOptions = undefined;`
      ),
      work: [2, 3]
    },
    'an observer that takes the options away before every hook': {
      pages,
      files: site(`nuxt.hooks.beforeEach(({ name, args: [context] }) => {
        if (name === 'content:file:beforeParse' && context.file.id.startsWith('v4'))
          context.parserOptions = undefined;
      });`),
      work: [2, 3]
    },
    'a hook that takes the options away while a page is read': {
      pages,
      files: hook(
        `if (file.id.startsWith('v2')) parserOptions.markdown.rehypePlugins.own = {
          instance: () => () => { context.parserOptions = undefined; }
        };`
      ),
      work: [1, 3],
      alike: true
    },
    'a Content transformer': {
      pages,
      build: `transformers: [import.meta.dirname + '/own.ts'],`,
      files: { 'own.ts': ownTransformer },
      work: [1, 3]
    },
    'a Content transformer a module adds late': {
      pages,
      files: {
        'own.ts': ownTransformer,
        ...site(`nuxt.hook('modules:done', () => {
          (nuxt.options.content.build.transformers ??= []).push(import.meta.dirname + '/own.ts');
        });`)
      },
      work: [1, 3]
    },
    'a single version': { pages, versions: 1, work: [1, 3], alike: true },

    'an observer that changes a page after every hook': {
      pages,
      files: site(`nuxt.hook('modules:done', () => {
        nuxt.hooks.afterEach(({ name, args: [{ file }] }) => {
          if (name === 'content:file:beforeParse' && file.id.startsWith('v4'))
            file.body = file.body.replace('Same', 'Changed');
        });
      });`),
      work: [2, 3]
    },
    'an observer that changes the theme after every hook': {
      pages,
      files: site(`nuxt.hook('modules:done', () => {
        nuxt.hooks.afterEach(({ name, args: [{ file, parserOptions }] }) => {
          if (name !== 'content:file:beforeParse' || !/^v[45]/.test(file.id)) return;
          const { highlight } = parserOptions.markdown.rehypePlugins;
          ${noTheme}
        });
      });`),
      work: [1, 3]
    },
    'a wrapper around the call of every hook': {
      pages,
      files: site(`nuxt.hook('modules:done', () => {
        const { callHook } = nuxt;
        nuxt.callHook = async (name, ...args) => {
          await callHook(name, ...args);
          if (name === 'content:file:beforeParse' && args[0].file.id.startsWith('v4'))
            args[0].file.body = args[0].file.body.replace('Same', 'Changed');
        };
      });`),
      work: [2, 3]
    },

    'a Shiki transformer that goes on from the end of a block': {
      pages,
      highlight: `theme: { default: 'github-light', dark: 'github-dark' }`,
      files: {
        'mdc.config.ts': `export default { shiki: { transformers: [{
          name: 'own',
          pre(node) {
            const { shiki } = globalThis;
            const { lang, themes } = this.options;
            const { grammarState } = shiki.codeToTokens('/* A comment', {
              lang, themes, defaultColor: false
            });
            const { tokens } = shiki.codeToTokens('goes on */', {
              lang, theme: themes.default, grammarState
            });
            this.addClassToHast(node, tokens[0].map(({ color }) => color).join());
          }
        }] } };`,
        ...hook(
          `if (late) highlight.options.theme.default = (await import('shiki/themes/nord.mjs')).default;`
        )
      },
      work: [1, 8, 4]
    },
    'a Shiki transformer': {
      pages,
      files: {
        'mdc.config.ts': `export default { shiki: { transformers: [{
          name: 'own',
          pre(node) {
            globalThis.run.calls = (globalThis.run.calls ?? 0) + 1;
            this.addClassToHast(node, 'call-' + globalThis.run.calls);
          }
        }] } };`
      },
      work: [1, 3]
    },
    'a name for a language that Shiki does not have': {
      pages,
      files: {
        // The hooks of a config come first, and so does what they set up.
        'layers/own/nuxt.config.ts': `export default { hooks: {
          'mdc:configSources': (paths) => { paths.push(import.meta.dirname + '/mdc.mjs'); }
        } };`,
        'layers/own/mdc.mjs': `export default { shiki: { setup(highlighter) {
          highlighter.setLangAlias('own', 'missing');
        } } };`
      },
      work: [1, 3],
      alike: true
    },
    'a highlighter a hook wraps': {
      pages,
      files: hook(
        `if (late && !calls) highlight.options.highlighter = count(highlight.options.highlighter);`,
        countCalls
      ),
      work: [1, 3]
    },
    'a highlighter an observer wraps before every hook': {
      pages,
      files: site(`${countCalls}
        let wrapped;
        nuxt.hooks.beforeEach(({ name, args }) => {
          if (wrapped || name !== 'content:file:beforeParse') return;
          const { options } = args[0].parserOptions.markdown.rehypePlugins.highlight;
          wrapped = options.highlighter = count(options.highlighter);
        });`),
      work: [1, 3]
    },
    'a highlighter that was wrapped before': {
      pages,
      // Content keeps its plugin for the next build of the same process.
      sameHighlighter: true,
      files: site(`${countCalls}
        const { options } = globalThis.highlight;
        options.highlighter = count(options.highlighter);`),
      work: [1, 15]
    },
    'a highlight plugin a hook wraps': {
      pages,
      files: hook(`if (!file.id.startsWith('v4')) return;
        const { instance } = highlight;
        highlight.instance = function (options) {
          const transform = instance.call(this, options);
          return async (tree, file) => {
            await transform(tree, file);
            tree.children[0].properties.path = file.path;
          };
        };`),
      work: [1, 3]
    },
    'a highlight plugin of its own': {
      pages,
      highlight: `instance: () => (tree, file) => {
        tree.children[0].properties.path = file.path;
      }`,
      work: [1, 0]
    },
    'a highlighter that is another one while a page is read': {
      pages: { 'v1/same.md': same, 'v2/same.md': same, 'v3/same.md': same },
      remark: `[import.meta.dirname + '/reading.mjs']: {}`,
      files: {
        // Not in a hook, so nothing but the highlighter can tell. Content
        // imports the plugin for every page, and that calls this every time.
        'reading.mjs': `const plugin = Object.assign(() => () => {}, { textOnly: true });
        export const then = (resolve) => {
          globalThis.run.reading?.();
          resolve({ default: plugin });
        };`,
        ...hook(
          `if (!file.id.startsWith('v2')) return;
          const { options } = highlight;
          const { highlighter } = options;
          run.reading = () => {
            options.highlighter = async () => ({
              tree: [{ type: 'text', value: 'swapped' }], className: 'swapped', inlineStyle: ''
            });
          };
          changeBack = () => {
            options.highlighter = highlighter;
            run.reading = changeBack = undefined;
          };`,
          `let changeBack;
          nuxt.hook('content:file:afterParse', () => changeBack?.());`
        )
      },
      work: [1, 3]
    },

    'a theme a hook changes': {
      pages,
      files: hook(`if (late) ${noTheme}`),
      work: [1, 3]
    },
    'a theme a hook replaces': {
      pages,
      files: hook(`if (late) highlight.options.theme = { default: 'none' };`),
      work: [1, 3]
    },
    'one colour of a theme a hook changes': {
      pages,
      // Shiki reads a theme anew whenever it used another one in between.
      highlight: `theme: { default: 'github-light', dark: 'github-dark' }`,
      files: hook(`if (late)
        for (const { scope, settings } of highlight.options.theme.default.tokenColors)
          if (scope?.includes('comment')) settings.foreground = '#123456';`),
      work: [1, 6, 4]
    },
    'a theme of the same name with a colour of its own': {
      pages,
      files: hook(`const { theme } = highlight.options;
      const { default: { tokenColors, ...other } } = theme;
      if (late) theme.default = { ...other, tokenColors: tokenColors.map((rule) => ({
        ...rule, settings: { ...rule.settings, foreground: '#123456' }
      })) };`),
      work: [1, 6, 4]
    },
    'a theme that holds itself': {
      pages,
      files: hook(`const { default: own } = highlight.options.theme;
      if (late) {
        own.self = own;
        for (const { scope, settings } of own.tokenColors)
          if (scope?.includes('comment')) settings.foreground = '#123456';
      }`),
      // Prepared anew for each of its six blocks, and the dark one is not.
      work: [1, 6, 9]
    },
    'a theme with three colours': {
      pages,
      highlight: `theme: { default: 'github-light', dark: 'github-dark', sepia: 'monokai' }`,
      work: [1, 3, 4],
      alike: true
    },
    'a theme of its own': {
      pages,
      // No colour for all the text, and names of colours in place of numbers.
      highlight: `theme: { dark: 'github-dark', default: {
        name: 'own',
        type: 'light',
        colors: { 'editor.foreground': 'tomato', 'editor.background': 'white' },
        tokenColors: [{ scope: 'comment', settings: { foreground: 'green' } }]
      } }`,
      work: [1, 3, 3],
      alike: true
    },
    'a theme a hook changes behind a wrapped highlighter': {
      pages,
      files: hook(`const { highlighter } = highlight.options;
        highlight.options.highlighter = (...args) => highlighter(...args);
        if (late) ${noTheme}`),
      work: [1, 3]
    },
    'a theme a hook changes in a single version': {
      pages,
      versions: 1,
      files: hook(`if (late) ${noTheme}`),
      work: [1, 3]
    },
    'a theme a hook changes for pages that differ besides their code': {
      // The last one repeats the first, and that one was never kept.
      pages: copies((version) =>
        same.replace('Same page', `Page ${version % 4}`)
      ),
      files: hook(`if (late) ${noTheme}`),
      work: [4, 3]
    },
    'a theme that changes back where Shiki does not see it': {
      pages,
      files: hook(
        `const { theme } = highlight.options;
        original ??= theme.default;
        const comment = original.tokenColors.find(({ scope }) => scope?.includes('comment'));
        colour ??= comment.settings.foreground;
        theme.default = file.id.startsWith('v3') ? 'none' : original;
        comment.settings.foreground = file.id.startsWith('v4') ? '#123456' : colour;`,
        'let original, colour;'
      ),
      work: [1, 6, 4]
    },
    'a theme that another page changes once others are past their hooks': {
      pages: {
        'v1/same.md': same,
        'v2/same.md': same,
        'v3/same.md': same,
        'v3/change.md': '# Change\n'
      },
      files: hook(
        `if (!file.id.startsWith('v3')) return;
        // Both pages go on in the same turn of the event loop.
        if (++waiting > 1) goOn();
        await both;
        if (!file.id.endsWith('change.md')) return;
        for (let turn = 0; turn < 99 && run.parses < 3; turn++) await null;
        ${noTheme}`,
        `let goOn, waiting = 0;
        const both = new Promise((resolve) => { goOn = resolve; });`
      ),
      work: [2, 3]
    },
    'a theme that is another one while a block is read': {
      pages: {
        'v1/same.md': same,
        'v2/held.md': held,
        'v3/held.md': held
      },
      files: hook(
        `if (!file.id.startsWith('v2')) return;
        // Left behind by the hook, which has ended by then.
        soon(() => run.held.block).then(() => {
          original = highlight.options.theme.default;
          ${noTheme}
          run.held.block();
        });`,
        `let original;
        nuxt.hook('content:file:afterParse', () => {
          if (original) globalThis.highlight.options.theme.default = original;
        });`
      ),
      work: [2, 4]
    },
    'a theme that the hook of another page changes while Shiki reads it': {
      pages: {
        'v1/same.md': same,
        'v2/held.md': held,
        'v2/change.md': '# Change\n',
        'v3/held.md': held
      },
      versions: 1,
      memory: { v2: '(key) => pages[key]' },
      files: hook(
        `parserOptions.markdown.rehypePlugins.own = { instance: () => async (tree) => {
          if (tree.children[0].children[0].value === 'Change') await soon(() => run.held.block);
        } };`,
        `nuxt.hook('content:file:afterParse', async ({ file }) => {
          if (!file.id.endsWith('change.md')) return;
          const { highlight } = globalThis;
          const { default: original } = highlight.options.theme;
          ${noTheme}
          // Shiki looks at the clock for every line, and has the theme by then.
          run.look = () => { highlight.options.theme.default = original; };
          run.held.block();
          await soon(() => highlight.options.theme.default === original);
        });`
      ),
      work: [3, 4]
    },
    'a plugin that calls the highlighter in its own ways': {
      pages,
      files: hook(`const version = Number(file.id[1]);
        class Lines { includes(line) { return line === version; } }
        parserOptions.markdown.rehypePlugins.own = { instance: () => async (tree) => {
          const { highlighter, theme } = highlight.options;
          const add = async (code, options, own = theme) => {
            const result = highlighter(code, 'ts', own, options);
            // Shiki has the options, and reads them later.
            if (version === options.changes) options.highlights.push(1);
            const { tree: children, className, style } = await result;
            tree.children.push({
              type: 'element', tagName: 'pre', properties: { className, style }, children
            });
          };
          const code = (name) => ['const', name, '= 1;\\n\\n\\n\\n\\n'].join(' ');
          await add(code('method'), { highlights: { includes: (line) => line === version } });
          await add(code('instance'), { highlights: new Lines() });
          await add(code('theme'), { highlights: [] });
          await add(code('theme'), { highlights: [] }, { default: 'none' });
          await add(code('kept'), { highlights: [], changes: 1 });
          await add(code('known'), { highlights: [], changes: 2 });
          // The same lines, in an array that Node writes in other bytes.
          await add(code('array'), { highlights: version === 3 ? Array(1).fill(1) : [1] });
        } };`),
      work: [1, 9]
    }
  };
  const runs = new Map<string, { without: Run; once: Run }>();
  // Three processes at a time, which takes half as long.
  beforeAll(() => Promise.all([0, 1, 2].map(run)));
  async function run(part: number) {
    const loads: Load[] = [];
    const names = Object.keys(sites).filter((_, index) => index % 3 === part);
    const last = names.map((name) => {
      const { sameHighlighter, ...site } = sites[name]!;
      const path = write(name, site);
      // The build before it, whose highlighter it gets.
      if (sameHighlighter) loads.push([write(`before ${name}`, site), 'with']);
      loads.push(
        [path, 'without', sameHighlighter],
        [path, 'with', sameHighlighter]
      );
      return loads.length;
    });
    const results = await load(loads as [Load, ...Load[]]);
    for (const [index, name] of names.entries())
      runs.set(name, {
        without: results[last[index]! - 2]!,
        once: results[last[index]! - 1]!
      });
  }

  it.each(Object.keys(sites))('stores what Content stores: %s', (name) => {
    const { without, once } = runs.get(name)!;
    const { pages, alike = false, work } = sites[name]!;

    // What the site does has to show in pages with the same text. Otherwise
    // there would be nothing to get wrong.
    const first = new Map<string, unknown>();
    const stored = Object.entries(pages).map(([path, text]) => {
      const id = `${path.split('/')[0]}/${path}`;
      const row = without.rows._development_cache!.find((row) => row.id === id);
      const { title, description, body } = JSON.parse(row!.value) as Page;
      const page = { title, description, body };
      if (!first.has(text)) first.set(text, page);
      return isDeepStrictEqual(page, first.get(text));
    });
    expect(stored.every(Boolean)).toBe(alike);

    expect(once.rows).toEqual(without.rows);
    expect(once.warnings).toEqual(without.warnings);
    expect(once.left).toEqual(without.left);
    expect(once.parses).toBe(without.parses);
    expect(once.highlights.toSorted()).toEqual(without.highlights.toSorted());
    const { texts, lines, themes } = once;
    expect([texts, lines, themes].slice(0, work.length)).toEqual(work);
  });
});
