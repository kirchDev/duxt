/**
 * The boot script for synced tab groups, in the head of every page.
 *
 * In the HEAD, not at the end of the body: a browser paints what has arrived
 * before the parser reaches a body-end script, so on a slow response the
 * default tab showed first. From the head it watches the parser and restores
 * each group as it arrives. Inline and classic, so it runs before the app's
 * module entry, which is deferred — the markup is restored before Vue hydrates
 * it. See `app/utils/tab-sync.ts` for why that is what removes the jump.
 *
 * A plugin rather than a line in `app.vue`, because `app.vue` is layer material
 * a consumer may replace, and replacing it must not quietly bring the jump back.
 */
export default defineNuxtPlugin(() => {
  useHead({
    script: [
      {
        key: 'duxt-tab-sync',
        tagPosition: 'head',
        innerHTML: duxtTabSyncScript()
      }
    ]
  });
});
