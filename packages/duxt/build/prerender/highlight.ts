import type { Nuxt } from '@nuxt/schema';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import type { HighlighterCore, LanguageInput } from 'shiki';
import { bundledLanguages, type BundledLanguage } from 'shiki/langs';
import { restoreParseCache } from '../content/content-cache';
import { prepareThemeOnce, readOnce, scanOnce } from './parse-once';

const key = Symbol.for('duxt.prerender.setupShiki');
const context = globalThis as typeof globalThis & {
  [key]?: (highlighter: HighlighterCore) => Promise<void>;
};

export function setupPrerenderHighlight(nuxt: Nuxt, cache?: string) {
  const content = nuxt.options.content;
  if (!content) return;
  readOnce(nuxt);
  const highlight = content.build?.markdown?.highlight;

  if (highlight && highlight.langs?.length) {
    const languages = highlight.langs.flatMap((language): LanguageInput[] => {
      if (typeof language !== 'string') return [language];
      const grammar = bundledLanguages[language as BundledLanguage];
      return grammar ? [grammar] : [];
    });
    // Embedded grammars must already exist when concurrent Markdown parses start.
    context[key] = async (highlighter) => {
      await highlighter.loadLanguage(...new Set(languages));
      scanOnce(nuxt, highlighter);
      await prepareThemeOnce(nuxt);
    };
    nuxt.hook('mdc:configSources', (configs) => {
      configs.push(
        fileURLToPath(new URL('./highlight.config.ts', import.meta.url))
      );
    });
    nuxt.hook('close', () => {
      delete context[key];
    });
  } else if (!cache) return;

  // Content's ordinary parse cache may contain tokens from lazy grammar loads.
  const database = content._localDatabase ?? { type: 'sqlite' as const };
  if (database.type !== 'sqlite') return;
  const filename = database.filename ?? '.data/content/contents.sqlite';
  if (filename === ':memory:') return;
  const path = resolve(nuxt.options.rootDir, `${filename}.prerender`);
  content._localDatabase = { ...database, filename: path };
  if (cache) restoreParseCache(cache, path);
  return path;
}
