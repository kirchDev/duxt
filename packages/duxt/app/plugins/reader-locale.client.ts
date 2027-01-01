import { isNavigationFailure, NavigationFailureType } from 'vue-router';

/**
 * Change a prerendered page to its reader's language once it is hydrated.
 *
 * `served-locale.ts` held that language back. The change is not a visit of its
 * own: it replaces the history entry and leaves scroll position and focus where
 * they are. A reader who chose a language meanwhile keeps that one.
 */
export default defineNuxtPlugin({
  name: 'duxt:reader-locale',
  dependsOn: ['duxt:served-locale', 'i18n:plugin:route-locale-detect'],
  setup(nuxtApp) {
    const reader = nuxtApp.$duxtReader;
    const i18n = nuxtApp.$i18n;
    const router = useRouter();
    const feedReader = useState('duxt:feed-reader-locale');
    const detected = i18n.localeCodes.value.find(
      (code) => code === reader.locale
    );
    if (!detected || detected === i18n.locale.value) return;
    type Locale = typeof detected;

    // i18n stores each language it sets, the served one included. It sets that
    // here and again in its own middleware, which was added before this one.
    let holding = true;
    const keepStored = () => {
      if (holding) i18n.setLocaleCookie(detected);
    };
    keepStored();
    addRouteMiddleware('duxt-reader-locale', keepStored, { global: true });

    nuxtApp.hook('app:beforeMount', () => {
      holding = false;
      const change = {
        oldLocale: i18n.locale.value,
        newLocale: detected as Locale,
        initialSetup: true,
        context: nuxtApp
      };
      let chosen = false;
      let left = false;
      const stops = [
        nuxtApp.hook('i18n:beforeLocaleSwitch', (other) => {
          chosen ||= other !== change;
        }),
        router.beforeEach((to, from) => {
          left ||= to.path !== from.path || to.hash !== from.hash;
        }),
        // The entry of the active language is a link to the page itself.
        router.afterEach((_to, _from, failure) => {
          left ||= isNavigationFailure(
            failure,
            NavigationFailureType.duplicated
          );
        })
      ];

      // Last among the hooks: i18n's `ssg-detect` sets the language of the
      // route there. A page with an async setup is hydrated only later.
      const hydrated = Promise.all([
        new Promise<void>((resolve) => {
          nuxtApp.hooks.hookOnce('app:mounted', () => resolve());
        }),
        new Promise<void>((resolve) => {
          nuxtApp.hooks.hookOnce('app:suspense:resolve', () => resolve());
        })
      ]);

      void hydrated.then(async () => {
        await nuxtApp.callHook('i18n:beforeLocaleSwitch', change);
        const locale = change.newLocale;
        await i18n.loadLocaleMessages(locale);
        for (const stop of stops) stop();

        const prefixed = i18n.strategy !== 'no_prefix';
        if (chosen || (prefixed && left)) return;
        // A feed link keeps the language it names. The next page returns to the
        // reader's.
        if (feedReader.value || router.currentRoute.value.meta.duxtFeedLocale) {
          feedReader.value = locale;
          return;
        }

        // Not `setLocale`, which loads the strings once more: whatever the
        // reader does in that time would be overwritten when they arrive.
        i18n.locale.value = locale;
        // Without prefixes the detected language is stored since the start.
        // Another one by now is a choice made on another page of the site, such
        // as the one around a live window, and stays.
        const stored = i18n.getLocaleCookie();
        if (prefixed || !stored || stored === detected)
          i18n.setLocaleCookie(locale);
        reader.changing = true;
        await nuxtApp.callHook('i18n:localeSwitched', change);
        reader.changing = false;
        if (prefixed) await nuxtApp.runWithContext(() => replacePage(locale));
      });
    });

    /** Open the same page in `locale`, in the place of the one on screen. */
    async function replacePage(locale: Locale) {
      const { path, hash } = router.currentRoute.value;
      const address = nuxtApp.$switchLocalePath(locale);
      const target = router.resolve(address);
      // Without an address of its own there, or on another domain, i18n decides.
      if (!address.startsWith('/') || target.path === path)
        return i18n.setLocale(locale);

      const refocus = focusKeeper();
      const unmark = router.beforeEach((to) => {
        if ((to.redirectedFrom ?? to).path !== target.path) return;
        to.meta.scrollToTop = false;
        to.meta.duxtKeepsPlace = true;
      });
      try {
        await router.replace({ path: target.path, query: target.query, hash });
      } finally {
        unmark();
      }
      await nuxtApp.$duxtArrival.loaded;
      await nextTick();
      refocus();
    }
  }
});

/**
 * The other language is a new page, and a focused element of the old one is
 * gone with it. Its counterpart is the element at the same place.
 */
function focusKeeper() {
  const focused = document.activeElement;
  const place: number[] = [];
  for (let node = focused; node?.parentElement; node = node.parentElement)
    place.unshift([...node.parentElement.children].indexOf(node));

  return () => {
    // Still there, or the reader has moved on.
    if (focused?.isConnected || document.activeElement !== document.body)
      return;
    const counterpart = place.reduce<Element | undefined>(
      (node, index) => node?.children[index],
      document.documentElement
    );
    if (
      counterpart instanceof HTMLElement &&
      counterpart.tagName === focused?.tagName
    )
      counterpart.focus({ preventScroll: true });
  };
}
