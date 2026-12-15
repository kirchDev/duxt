import type { Nuxt } from '@nuxt/schema';
import { fileURLToPath } from 'node:url';
import type { HighlighterCore, LanguageInput } from 'shiki';
import { bundledLanguages, type BundledLanguage } from 'shiki/langs';

const key = Symbol.for('duxt.prerender.setupShiki');
const context = globalThis as typeof globalThis & {
  [key]?: (highlighter: HighlighterCore) => Promise<void>;
};

export function setupPrerenderHighlight(nuxt: Nuxt) {
  const content = nuxt.options.content;
  if (!content) return;
  const highlight = content.build?.markdown?.highlight;
  if (!highlight || !highlight.langs?.length) return;

  const languages = highlight.langs.flatMap((language): LanguageInput[] => {
    if (typeof language !== 'string') return [language];
    const grammar = bundledLanguages[language as BundledLanguage];
    return grammar ? [grammar] : [];
  });
  // Embedded grammars must already exist when concurrent Markdown parses start.
  context[key] = (highlighter) =>
    highlighter.loadLanguage(...new Set(languages));
  nuxt.hook('mdc:configSources', (configs) => {
    configs.push(
      fileURLToPath(new URL('./highlight.config.ts', import.meta.url))
    );
  });
  nuxt.hook('close', () => {
    delete context[key];
  });

  // Content's ordinary parse cache may contain tokens from lazy grammar loads.
  const database = content._localDatabase ?? { type: 'sqlite' as const };
  if (database.type !== 'sqlite') return;
  const filename = database.filename ?? '.data/content/contents.sqlite';
  if (filename === ':memory:') return;
  content._localDatabase = { ...database, filename: `${filename}.prerender` };
}
