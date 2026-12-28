/**
 * How the reader got to the page, for `useDuxtPageFocus`.
 *
 * A plugin, because the page being opened mounts too late to see either: Back
 * and Forward are known only while the navigation starts, and a page in another
 * layout can mount after its loading has ended.
 */
export default defineNuxtPlugin({
  name: 'duxt:arrival',
  setup(nuxtApp) {
    const router = useRouter();
    const arrival = {
      /** Back or Forward led here. */
      traversed: false,
      /** Resolves when Nuxt is about to scroll the page into position. */
      loaded: Promise.resolve()
    };

    let popped = false;
    router.options.history.listen(() => {
      popped = true;
    });
    router.beforeEach(() => {
      arrival.traversed = popped;
      popped = false;
    });
    router.afterEach((_to, _from, failure) => {
      if (failure) return;
      arrival.loaded = new Promise((resolve) => {
        nuxtApp.hooks.hookOnce('page:loading:end', () => resolve());
      });
    });

    return { provide: { duxtArrival: arrival } };
  }
});
