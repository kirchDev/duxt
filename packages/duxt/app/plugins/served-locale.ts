/**
 * A prerendered page hydrates in the language of its HTML.
 *
 * i18n detects the reader's language while the app starts. The server never saw
 * that reader, so Vue would hydrate the page in another language than the HTML
 * holds. This keeps the served language until the app mounts and remembers the
 * detected one, which `reader-locale.client.ts` changes to.
 *
 * BEFORE i18n's plugins: the first of them that sets a language runs right
 * after it is registered.
 */
export default defineNuxtPlugin({
  name: 'duxt:served-locale',
  enforce: 'pre',
  setup(nuxtApp) {
    const reader = {
      /** The language i18n detected for the reader of a prerendered page. */
      locale: undefined as string | undefined,
      /** The app is changing to it: neither a choice nor a visit. */
      changing: false
    };
    const provide = { duxtReader: reader };

    if (import.meta.server) {
      // A page rendered per request already is in its reader's language.
      if (import.meta.prerender)
        nuxtApp.hook('app:rendered', () => {
          useState('duxt:served-locale').value = nuxtApp.$i18n.locale.value;
        });
      return { provide };
    }

    const served = useState<typeof nuxtApp.$i18n.locale.value | undefined>(
      'duxt:served-locale'
    ).value;
    if (served) {
      const release = nuxtApp.hook('i18n:beforeLocaleSwitch', (change) => {
        reader.locale ??= change.newLocale;
        change.newLocale = served;
      });
      nuxtApp.hook('app:beforeMount', release);
    }

    return { provide };
  }
});
