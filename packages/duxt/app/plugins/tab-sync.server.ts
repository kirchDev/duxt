/**
 * The boot script for synced tab groups, at the end of every page's body.
 *
 * At the END: it moves groups that must already have been parsed. Inline and
 * classic: it runs as the parser reaches it, before the app's module entry,
 * which is deferred — so the markup is restored before Vue hydrates it. See
 * `app/utils/tab-sync.ts` for why that is what removes the jump.
 *
 * A plugin rather than a line in `app.vue`, because `app.vue` is layer material
 * a consumer may replace, and replacing it must not quietly bring the jump back.
 */
export default defineNuxtPlugin(() => {
  useHead({
    script: [
      {
        key: 'duxt-tab-sync',
        tagPosition: 'bodyClose',
        innerHTML: duxtTabSyncScript()
      }
    ]
  });
});
