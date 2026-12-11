/**
 * The resolved config, computed once per reader position rather than once per
 * component.
 *
 * `useDuxtConfig()` used to be a computed of its own in every component that
 * called it — 34 of them on a docs page — and each one merged the whole config,
 * appended the generated sections and walked every text field again on every
 * navigation. On duxt.app that tree carries 110 resolved sources, and the work
 * came to roughly 40% of a client navigation and of every prerendered page.
 *
 * Three things make it cheap, and none of them changes an answer:
 *
 *  - the manifest is resolved for a locale ONCE. Sources do not depend on the
 *    page being read, only their display texts depend on the language;
 *  - the rest is resolved once per (locale, path) and shared by every caller;
 *  - a top-level key whose resolved value did not change between two paths
 *    keeps the SAME object, so a component reading only `sections` is not
 *    re-rendered because `footer` was rebuilt next to it.
 *
 * Pure, and outside the composable, so the equivalence with the old one-shot
 * resolution is a unit test rather than a claim.
 */
import { resolveDuxtTexts, type DuxtTextLookup } from './duxt-text';
import { withGeneratedSections } from './generated-sections';
import { deepFreeze } from './prerender/freeze';

type Plain = Record<string, unknown>;

/** How many positions are kept; a reader goes back and forth between a few. */
const LIMIT = 32;

export interface DuxtConfigCache {
  /** The config as one component sees it, for one path in one locale. */
  resolve(
    merged: DuxtConfig,
    path: string,
    locale: string,
    lookup: DuxtTextLookup,
    catalogue?: unknown
  ): DuxtConfigResolved;
}

export interface DuxtConfigCacheOptions {
  /**
   * The merged configs this cache is handed never change in place: the
   * prerender's frozen copy (`prerender/share.ts`). Only then may a subtree be
   * answered by identity, because Nuxt's `updateAppConfig` edits app.config
   * in place and a reused answer would keep the old text. Every answer is
   * then frozen too, since it is handed to later pages as well.
   */
  immutable?: boolean;
}

export function createDuxtConfigCache(
  options: DuxtConfigCacheOptions = {}
): DuxtConfigCache {
  // Everything below is valid for ONE merged config. A new one — a hot reload
  // of app.config in development — starts over.
  // The locale's message catalogue is part of the answer too: i18n loads a
  // language's messages lazily, and a result resolved before they arrived
  // holds raw keys. A new catalogue object therefore starts over as well.
  let owner: DuxtConfig | undefined;
  const catalogues = new Map<string, unknown>();
  const sources = new Map<string, unknown>();
  const results = new Map<string, DuxtConfigResolved>();
  // Per locale, every subtree already resolved, by identity — for an immutable
  // config only. Two positions share all of it but `navigation` and
  // `sections`, and even those reuse most of their entries, so a new position
  // walks only what is new.
  const memos = new Map<string, WeakMap<object, unknown>>();
  const finish = <T>(value: T): T =>
    options.immutable ? deepFreeze(value) : value;
  const stable = new Map<
    string,
    Map<string, { json: string; value: unknown }>
  >();

  return {
    resolve(merged, path, locale, lookup, catalogue) {
      if (
        owner !== merged ||
        (catalogues.has(locale) && catalogues.get(locale) !== catalogue)
      ) {
        owner = merged;
        catalogues.clear();
        sources.clear();
        results.clear();
        stable.clear();
        memos.clear();
      }

      catalogues.set(locale, catalogue);
      const id = `${locale}\u0000${path}`;
      const hit = results.get(id);
      if (hit) {
        // Refresh its place, so the positions in use are the ones kept.
        results.delete(id);
        results.set(id, hit);
        return hit;
      }

      let memo = memos.get(locale);
      if (!memo && options.immutable) memos.set(locale, (memo = new WeakMap()));

      if (!sources.has(locale)) {
        sources.set(
          locale,
          finish(
            resolveDuxtTexts(merged.resolvedSources ?? [], locale, lookup, memo)
          )
        );
      }

      // The generated entries are appended from the RAW manifest, exactly as
      // before, and resolved with the rest of the tree — only the manifest
      // itself is left out of the walk, because it was resolved above.
      const { resolvedSources: _resolvedSources, ...rest } =
        withGeneratedSections(merged, path) as unknown as Plain;
      const texts = resolveDuxtTexts(rest, locale, lookup, memo) as Plain;

      let previous = stable.get(locale);
      if (!previous) stable.set(locale, (previous = new Map()));
      for (const [key, value] of Object.entries(texts)) {
        const known = previous.get(key);
        // The memo hands back the very object for a subtree it has seen, and
        // that is the common case; only a rebuilt one needs comparing.
        if (known && known.value === value) continue;
        const json = JSON.stringify(value) ?? 'undefined';
        if (known && known.json === json) texts[key] = known.value;
        else previous.set(key, { json, value });
      }

      const result = finish({
        ...texts,
        ...('resolvedSources' in merged
          ? { resolvedSources: sources.get(locale) }
          : {})
      }) as DuxtConfigResolved;

      results.set(id, result);
      if (results.size > LIMIT) {
        results.delete(results.keys().next().value!);
      }

      return result;
    }
  };
}
