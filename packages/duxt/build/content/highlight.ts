import { AsyncLocalStorage } from 'node:async_hooks';
import { fileURLToPath } from 'node:url';
import type { Nuxt } from '@nuxt/schema';
import type { HighlighterCore, LanguageRegistration } from 'shiki';
import { bundledLanguages, type BundledLanguage } from 'shiki/langs';
import { consoleFences } from './console-fences';
import { prepareThemeOnce, scanOnce } from './parse-once';

type Setup = (highlighter: HighlighterCore) => Promise<void>;
type Language = string | LanguageRegistration;

const key = Symbol.for('duxt.setupShiki');
const context = globalThis as typeof globalThis & {
  [key]?: AsyncLocalStorage<Setup>;
};
/** What a highlighter gets that is made for the page being parsed. */
const setups = (context[key] ??= new AsyncLocalStorage());

/** A step for MDC. The ones after it run inside of it. */
const during = (setup: Setup) => ({
  unified: {
    rehype: (processor: { use: (plugin: unknown) => unknown }) =>
      processor.use(
        () => (_tree: unknown, _file: unknown, next: () => void) =>
          setups.run(setup, next)
      )
  }
});

/**
 * Colour a block of code the same on whichever page it stands.
 *
 * Shiki colours the YAML on top of a Markdown example, or the CSS in a template
 * string, only if it knows that language by then. Content loads a language with
 * the first block that asks for it, and parses 25 pages at once. So blocks on
 * the first pages went without some of their colours, and two builds of the same
 * pages could differ. Now every language is there before the first block.
 */
export function setupHighlight(nuxt: Nuxt) {
  // Content makes the highlighter with the first block. For what configures it,
  // it asks the site it set up last, and a process may hold several. So this one
  // answers for a page of any of them, even if it highlights nothing itself. MDC
  // asks for the same list for the site, which has no use for this.
  nuxt.hook('mdc:configSources', (configs) => {
    if (setups.getStore())
      configs.push(
        fileURLToPath(new URL('./highlight.config.ts', import.meta.url))
      );
  });

  const content = nuxt.options.content || undefined;
  const markdown = content?.build?.markdown;
  if (!markdown) return;
  // Content keys its parse cache on these options. Old entries lack the
  // output markers and can have tabs expanded even with highlighting off.
  Object.assign(markdown, { duxtLanguages: 2 });

  nuxt.hook('content:file:beforeParse', (context) => {
    const { file, parserOptions } = context;
    const page = parserOptions?.markdown;
    if (!page || !file.body.includes('console')) return;
    const highlight = Boolean(page.rehypePlugins?.highlight);
    const tabs = file.body.includes('\t');
    if (highlight && !tabs && !file.body.includes('\r')) return;
    const configs = (page.configs as object[] | undefined) ?? [];
    // Keep the extra work local to this page in the collection.
    context.parserOptions = {
      ...parserOptions,
      markdown: {
        ...page,
        configs: [...configs, consoleFences(highlight, tabs)]
      }
    };
  });
  if (!markdown.highlight) return;

  // From then on `nuxt dev` parses one page at a time, as its author saves it.
  let ready = false;
  nuxt.hook('ready', () => {
    ready = true;
  });

  const setup =
    (languages: Language[]): Setup =>
    async (highlighter) => {
      for (const language of await inOrder(languages))
        // The others work without this one, and a block that needs it still
        // fails as it did.
        await highlighter.loadLanguage(language).catch(() => {});
      if (ready) return;
      // With more grammars there is more to scan, and most of it again for
      // every version of a page.
      scanOnce(nuxt, highlighter);
      await prepareThemeOnce(nuxt);
    };

  // So every page brings what its own site needs.
  const steps = new WeakMap<object, object>();
  nuxt.hook('content:file:beforeParse', ({ parserOptions }) => {
    const page = parserOptions?.markdown as
      | {
          configs?: object[];
          rehypePlugins?: { highlight?: { langs?: Language[] } };
        }
      | undefined;
    const plugin = page?.rehypePlugins?.highlight;
    if (!page || !plugin) return;
    const step = steps.get(plugin) ?? during(setup(plugin.langs ?? []));
    steps.set(plugin, step);
    // The pages of a collection have one list.
    if (!page.configs?.includes(step))
      page.configs = [...(page.configs ?? []), step];
  });
}

/**
 * The languages in the order to load them, each with the grammars it brings.
 *
 * With each language, Shiki loads those again that embed it and are there
 * already. So the ones that embed many come last. A grammar of the site's own
 * may build on any of them and comes after that.
 */
async function inOrder(languages: Language[]) {
  const bundled = await Promise.all(
    languages.map(async (language) =>
      typeof language === 'string'
        ? (await bundledLanguages[language as BundledLanguage]?.())?.default
        : undefined
    )
  );
  const embedded = (grammars: LanguageRegistration[]) =>
    Math.max(
      ...grammars.map(({ embeddedLangsLazy }) => embeddedLangsLazy?.length ?? 0)
    );
  return [
    // Several names stand for one language.
    ...[...new Set(bundled)]
      .filter((grammars) => grammars !== undefined)
      .sort((a, b) => embedded(a) - embedded(b)),
    ...languages.filter((language) => typeof language !== 'string')
  ];
}
