import type { Nuxt } from '@nuxt/schema';

/**
 * Grammars an integration layer needs in the RUNTIME highlighter.
 *
 * The core writes `#build/duxt-grammars.mjs` from the languages it highlights
 * in the browser itself — the package-manager block, JSON, the landing demos.
 * A layer that colours code at runtime too (the API reference's request
 * samples) adds its languages here during module setup, and pays for exactly
 * those. Read when the template is written, so module order does not matter.
 *
 * A helper on `@kirchdev/duxt/integration` rather than a hook: it has one
 * job, and a hook name is public surface that can never be removed.
 */
export function addRuntimeGrammars(
  nuxt: Pick<Nuxt, 'options'>,
  languages: Iterable<string | undefined>
): void {
  const holder = nuxt as { _duxtRuntimeGrammars?: Set<string> };
  holder._duxtRuntimeGrammars ??= new Set();
  for (const language of languages)
    if (language) holder._duxtRuntimeGrammars.add(language);
}

/** What `addRuntimeGrammars` collected, sorted. */
export function runtimeGrammars(nuxt: Pick<Nuxt, 'options'>): string[] {
  return [
    ...((nuxt as { _duxtRuntimeGrammars?: Set<string> })._duxtRuntimeGrammars ??
      [])
  ].sort();
}
