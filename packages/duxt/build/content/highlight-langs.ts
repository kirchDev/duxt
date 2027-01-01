/**
 * EVERY language Shiki ships, aliases included — the list Content highlights
 * fences with.
 *
 * Split from `nuxt.config.ts` for the reason `sources-resolve.ts` is split from
 * `sources.ts`: the config half imports `nuxt/config` and a Vite plugin, and a
 * test cannot load either. This half is data, so `tests/highlight-langs.test.ts`
 * can check the same array the build uses rather than a copy of it.
 *
 * A documentation site can show code in any language. Content merges the
 * site's list with the layer's and loads the grammars at build time. The
 * browser highlighter in `app/utils/code-highlight.ts` has its own, shorter list.
 *
 * The NAMES do reach it. `@nuxtjs/mdc` copies these options into
 * `runtimeConfig.public.mdc.highlight` for its runtime highlighter, so the list
 * is part of the public config inlined into every page — about 2.8 kB of a
 * docs page's HTML on duxt.app — and of the config Nitro copies per request.
 *
 * MDC looks up a language by its exact name. Include the aliases it can
 * import. Once a grammar has loaded, Shiki also knows its other names.
 *
 * Read from `shiki` rather than typed out: a hand-written list goes stale at the
 * next release. The ids come from the layer's `shiki`, the grammars from the
 * `@shikijs/langs` that Content resolves, and a site's lockfile can hold the two
 * at different versions. A name Content cannot load is left out, because one
 * missing over there throws during the build rather than degrading.
 */
import { createRequire } from 'node:module';
// Metadata and a lazy import map, not the grammars themselves: importing this
// costs 3 KB gzip and loads nothing.
import { type BundledLanguage, bundledLanguagesInfo } from 'shiki/langs';

/**
 * A name Content can turn into a package subpath.
 *
 * Content resolves each configured language as `@shikijs/langs/<name>`, and four
 * of Shiki's aliases cannot be a file there: `c++`, `c#`, `f#` and `文言`. They
 * are not missing grammars — `cpp`, `csharp`, `fsharp` and `wenyan` all exist —
 * only names no `exports` pattern can serve. Passing one through anyway is not a
 * fence that degrades but a BUILD THAT THROWS, because Content imports every
 * configured language eagerly when it creates the highlighter.
 *
 * A ```c++``` fence colours all the same. `highlight.ts` loads every grammar
 * before the first block, and a loaded grammar brings its aliases with it.
 */
const subpathSafe = /^[a-z0-9][a-z0-9._-]*$/;

/**
 * Cast because `bundledLanguagesInfo` types `id` and `aliases` as plain strings
 * while Content's `langs` takes the `BundledLanguage` union — which is built from
 * these very names, ids and aliases alike. So it narrows a string back to the
 * union it came from rather than asserting anything new, and the test beside this
 * file checks the values instead of trusting the cast.
 */
export const shikiLangs = [
  ...bundledLanguagesInfo.map((language) => language.id),
  ...bundledLanguagesInfo.flatMap((language) => language.aliases ?? [])
].filter((name) => subpathSafe.test(name)) as BundledLanguage[];

/** The names `resolve` finds a grammar for, asked as Content asks. */
export function loadableLangs(resolve: (id: string) => unknown) {
  return shikiLangs.filter((name) => {
    try {
      resolve(`@shikijs/langs/${name}`);
      return true;
    } catch {
      return false;
    }
  });
}

export const highlightLangs = loadableLangs(
  createRequire(createRequire(import.meta.url).resolve('@nuxt/content')).resolve
);
