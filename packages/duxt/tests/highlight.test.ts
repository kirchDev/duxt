import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Nuxt } from '@nuxt/schema';
import type { HighlighterCore, LanguageRegistration } from 'shiki';
import { type BundledLanguage, bundledLanguages } from 'shiki/langs';
import githubLight from 'shiki/themes/github-light.mjs';
import { describe, expect, it } from 'vitest';
import { codeToCopy } from '../app/lib/console-session';
import { setupHighlight } from '../build/content/highlight';
import { highlightLangs } from '../build/content/highlight-langs';

/**
 * Pages with one block of code, through the parser and the highlighter that
 * Content takes. A highlighter is made for the first block of a site, and every
 * other one goes through the same.
 */
type Language = string | LanguageRegistration;
type Block = [language: string, code: string];
interface Node {
  tag?: string;
  value?: string;
  props?: { code?: string; language?: string; class?: string | string[] };
  children?: Node[];
}

const content = createRequire(
  createRequire(import.meta.url).resolve('@nuxt/content')
);
const load = (path: string) =>
  import(/* @vite-ignore */ pathToFileURL(path).href);

/** Content asks the site it set up last, and keeps the answer. */
let mdcConfigs: () => Promise<unknown[]>;

/** A site as far as Content parses its pages, with the setup or without. */
async function site(
  languages: Language[] | false = highlightLangs,
  setup = true
) {
  const hooks: Record<string, ((...input: unknown[]) => unknown)[]> = {};
  const langs = languages || [];
  const markdown: object = { highlight: languages && { langs } };
  const nuxt = {
    options: { content: { build: { markdown } } },
    hook: (name: string, run: () => unknown) => (hooks[name] ??= []).push(run)
  } as unknown as Nuxt;
  const reach = async (name: string, ...input: unknown[]) => {
    for (const run of hooks[name] ?? []) await run(...input);
  };
  const configSources = async () => {
    const paths: string[] = [];
    await reach('mdc:configSources', paths);
    return paths;
  };
  if (setup) setupHighlight(nuxt);
  let configs: unknown[] | undefined;
  mdcConfigs = async () =>
    (configs ??= await Promise.all(
      (await configSources()).map(async (path) => (await load(path)).default)
    ));

  const [mdc, { createOnigurumaEngine }, wasm] = await Promise.all([
    load(join(dirname(content.resolve('@nuxtjs/mdc')), 'runtime/index.js')),
    load(content.resolve('shiki/engine/oniguruma')),
    load(content.resolve('shiki/wasm'))
  ]);
  const own = {} as { shiki?: HighlighterCore };
  const loads: string[] = [];
  const see = (shiki: HighlighterCore) => {
    own.shiki = shiki;
    const { loadLanguage } = shiki;
    shiki.loadLanguage = (...added) => {
      for (const grammars of added)
        loads.push([grammars].flat().at(-1)!.name as string);
      return loadLanguage.apply(shiki, added);
    };
  };
  const highlighter = mdc.createShikiHighlighter({
    engine: await createOnigurumaEngine(wasm),
    bundledLangs: Object.fromEntries(
      await Promise.all(
        langs.map(async (language) =>
          typeof language === 'string'
            ? [
                language,
                (await bundledLanguages[language as BundledLanguage]()).default
              ]
            : [language.name, language]
        )
      )
    ),
    getMdcConfigs: async () => [
      { shiki: { setup: see } },
      ...(await mdcConfigs())
    ]
  });
  const highlight = {
    instance: mdc.rehypeHighlight,
    langs,
    options: { highlighter, theme: { light: githubLight } }
  };
  const plugins = languages ? { highlight } : {};
  const page = { rehypePlugins: plugins } as { configs?: object[] };
  const parse = async (text: string) => {
    const context = {
      file: { path: 'example.md', body: text },
      parserOptions: { markdown: page }
    };
    await reach('content:file:beforeParse', context);
    const { body } = await mdc.parseMarkdown(text, {
      configs: context.parserOptions.markdown.configs,
      rehype: { plugins }
    });
    return body as Node;
  };
  const colours = ([language, code]: Block) =>
    parse(`\`\`\`\`${language}\n${code}\n\`\`\`\``);
  return { colours, configSources, loads, markdown, own, page, parse, reach };
}

const yamlInMarkdown: Block = ['md', '---\ntitle: Deploy\n---\n\n# Text'];

describe('console fences through MDC', () => {
  const outputs = (block: Node) =>
    block.children![0]!.children!.map((line) =>
      Boolean(line.props?.class?.includes('duxt-console-output'))
    );

  it.each([true, false])(
    'separates commands from output at lone carriage returns (highlighting %s)',
    async (highlight) => {
      const { colours } = await site(highlight ? ['console'] : false);
      const text = '$ pwd\r/home/reader\r$ whoami\rreader';
      const block = (await colours(['console', text])).children![0]!;
      const { code, language } = block.props!;
      expect(codeToCopy(code!, language)).toBe('pwd\nwhoami');
      expect(outputs(block)).toEqual([false, true, false, true]);
    }
  );

  it('distinguishes plain output without losing blank lines or continuations', async () => {
    const { colours } = await site(false);
    const text = ['Ready', '', '$ echo \\', '  hello', 'hello'].join('\n');
    const block = (await colours(['console', text])).children![0]!;
    expect(outputs(block)).toEqual([true, true, false, false, true]);
    const lines = block.children![0]!.children!;
    expect(lines.map((line) => line.children![0]!.value).join('')).toBe(
      text + '\n'
    );
  });

  it.each([true, false])(
    'keeps a tab after a dollar sign distinct from a prompt (highlighting %s)',
    async (highlight) => {
      const { colours } = await site(highlight ? ['console'] : false);
      const transcript = '$\tvalue\noutput';
      const block = (await colours(['console', transcript])).children![0]!;
      const { code, language } = block.props!;
      expect(codeToCopy(code!, language)).toBe(transcript + '\n');
      if (highlight) expect(outputs(block)).toEqual([false, false]);
    }
  );

  it('keeps tabs inside commands and marks tab-separated output', async () => {
    const { colours } = await site(['console']);
    const text = '$ echo "\t"\n$\tvalue';
    const block = (await colours(['console [Session]', text])).children![0]!;
    const { code, language } = block.props!;
    expect(codeToCopy(code!, language)).toBe('echo "\t"');
    expect(outputs(block)).toEqual([false, true]);
  });

  it('leaves other languages and the rest of the collection alone', async () => {
    const { parse, page } = await site(false);
    const source = '```bash\n$\tvalue\n```';
    const without = await (await site(false, false)).parse(source);
    const withConsole = await parse('```console\n$\tvalue\n```\n\n' + source);
    expect(withConsole.children![1]).toEqual(without.children![0]);
    expect(page.configs).toBeUndefined();
  });
});

describe('a block of code', () => {
  it.each<[what: string, block: Block, later: string]>([
    ['the YAML on top of a Markdown example', yamlInMarkdown, 'yaml'],
    ['a block in an MDC example', ['mdc', '```php\necho 1;\n```'], 'php'],
    [
      'the CSS in a template string',
      ['js', 'const note = css`.a { display: flex; }`;'],
      'ts-tags'
    ],
    [
      'a condition in an Angular template',
      ['html-derivative', '@if (open) {\n  <p>Open</p>\n}'],
      'angular-html'
    ],
    ['C++', ['c++', 'int one = 1;'], 'cpp'],
    [
      'C#',
      ['c#', 'class Hello { static void Main() { int x = 4; } }'],
      'csharp'
    ],
    ['F#', ['f#', 'let printNumber x = printfn "%d" x'], 'fsharp'],
    ['Wenyan', ['文言', '吾有一數。曰三。名之曰「甲」。書之。'], 'wenyan']
  ])(
    'has all its colours on the first page: %s',
    async (_what, block, later) => {
      const first = await (await site(highlightLangs, false)).colours(block);
      const second = await site(highlightLangs, false);
      await second.colours([later, '']);
      const all = await second.colours(block);
      // Without the setup, it depends on the pages before.
      expect(first).not.toEqual(all);

      expect(await (await site()).colours(block)).toEqual(all);
    }
  );

  it('cannot change any more with a language that comes later', async () => {
    const { colours, loads, own } = await site();
    await colours(['bash', '']);
    const before = loads.length;
    for (const language of highlightLangs) await colours([language, '']);
    expect(loads).toHaveLength(before);

    // Some are only part of others, and some find their own way into them.
    const grammars = await Promise.all(
      Object.values(bundledLanguages).map(async (get) => (await get()).default)
    );
    const names = new Set(grammars.flat().map(({ name }) => name));
    expect(own.shiki.getLoadedLanguages()).toEqual(
      expect.arrayContaining([...names, ...highlightLangs])
    );
  });

  it('waits for what a language embeds before that language', async () => {
    // Each that comes later has Shiki load the ones that embed it again.
    const { colours, loads } = await site();
    await colours(['bash', '']);
    const markdown = (await bundledLanguages.markdown()).default.at(-1)!;
    const embedded = markdown.embeddedLangsLazy!;
    expect(embedded.length).toBeGreaterThan(0);
    for (const name of embedded)
      expect(loads.indexOf(name), name).toBeLessThan(loads.indexOf('markdown'));
  });
});

describe('a grammar of the site itself', () => {
  const own: LanguageRegistration = {
    name: 'own',
    scopeName: 'source.own',
    embeddedLangs: ['yaml'],
    patterns: [{ include: 'source.yaml' }],
    repository: {}
  };

  it('may build on any other', async () => {
    const { colours } = await site([own, ...highlightLangs]);
    const code = 'title: Deploy';
    const lines = (body: Node) => body.children![0]!.children;
    expect(lines(await colours(['own', code]))).toEqual(
      lines(await colours(['yaml', code]))
    );
  });

  it('may add to another one from the first page on', async () => {
    const adding: LanguageRegistration = {
      name: 'own',
      scopeName: 'source.own',
      injectTo: ['source.shell'],
      injectionSelector: 'L:source.shell',
      patterns: [{ match: 'deploy', name: 'keyword' }],
      repository: {}
    };
    const block: Block = ['bash', 'echo deploy'];
    expect(
      await (await site([adding, ...highlightLangs])).colours(block)
    ).not.toEqual(await (await site()).colours(block));
  });

  it('takes no colours from the others if it is broken', async () => {
    const broken = { ...own, embeddedLangs: ['nowhere'] };
    const { colours } = await site([broken, ...highlightLangs]);
    expect(await colours(yamlInMarkdown)).toEqual(
      await (await site()).colours(yamlInMarkdown)
    );
    await expect(colours(['own', ''])).rejects.toThrow('nowhere');
  });
});

describe('two sites in one process', () => {
  // Both are set up before one of them parses its first page.
  it.each<[what: string, languages: Language[] | false, closed: boolean]>([
    ['knows others', ['bash', 'javascript'], false],
    ['is closed by then', ['bash', 'javascript'], true],
    ['highlights nothing', false, false]
  ])(
    'keep to their own languages when the later one %s',
    async (_what, languages, closed) => {
      const all = await (await site()).colours(yamlInMarkdown);
      const first = await site();
      const later = await site(languages);
      if (closed) await later.reach('close');
      expect(await first.colours(yamlInMarkdown)).toEqual(all);
    }
  );

  it('may parse at the same time', async () => {
    const all = await (await site()).colours(yamlInMarkdown);
    const sites = [await site(), await site(['bash', 'javascript'])] as const;
    const [colours] = await Promise.all([
      sites[0].colours(yamlInMarkdown),
      sites[1].colours(['bash', 'echo'])
    ]);
    expect(colours).toEqual(all);
    expect(sites[1].loads).toEqual(['shellscript', 'javascript']);
  });
});

describe('a build', () => {
  it('has Content parse pages again that it kept without the colours', async () => {
    const options = async (setup: boolean) =>
      JSON.stringify((await site(highlightLangs, setup)).markdown);
    expect(await options(true)).not.toBe(await options(false));
  });

  it('takes nothing of this into the site', async () => {
    const { colours, configSources } = await site();
    expect(await configSources()).toEqual([]);
    await colours(['bash', '']);
    expect(await configSources()).toEqual([]);
  });

  it('keeps lines only until it is ready', async () => {
    const kept = async ({ colours, own }: Awaited<ReturnType<typeof site>>) => {
      await colours(['bash', '']);
      return Object.hasOwn(own.shiki.getLanguage('yaml'), 'tokenizeLine');
    };
    const building = await site();
    expect(await kept(building)).toBe(true);
    await building.reach('ready');
    expect(await kept(building)).toBe(false);

    // `nuxt dev` found every page in its cache, and then one was saved.
    const started = await site();
    await started.reach('ready');
    expect(await kept(started)).toBe(false);
  });

  it('adds one step to the pages of a collection, behind those of the site', async () => {
    const { colours, page, parse } = await site();
    const own = {};
    page.configs = [own];
    for (let count = 0; count < 3; count++) await colours(['bash', '']);
    expect(page.configs).toEqual([own, expect.anything()]);
    // And none of them is in the way of a page without any code.
    expect((await parse('# Text')).children).toHaveLength(1);
  });

  it('refreshes the cache without enabling a disabled highlighter', async () => {
    const { colours, loads, markdown, page } = await site(false);
    expect(await colours(yamlInMarkdown)).toEqual(
      await (await site(false, false)).colours(yamlInMarkdown)
    );
    expect(loads).toEqual([]);
    expect(page).toEqual({ rehypePlugins: {} });
    expect(markdown).toEqual({ highlight: false, duxtLanguages: 2 });
  });
});
