import { START_LOCATION } from 'vue-router';

/**
 * A reload keeps the reader where they were.
 *
 * The browser restores the scroll position of a reloaded page by itself. Nuxt
 * then settles its first route with a `router.replace` of the same URL, and
 * hands that to its scroll behaviour as if the page had changed: with no
 * position saved — the router saves one only once a navigation in the app has
 * happened — that scrolls to the top, a moment after the reader saw their place.
 *
 * So that one navigation keeps the position the browser restored, unless it
 * names an anchor. Every later one goes to the scroll behaviour as it is: Nuxt
 * puts its own back once the first route is settled.
 */
export default defineNuxtPlugin({
  name: 'duxt:scroll-restore',
  setup(nuxtApp) {
    const router = nuxtApp.$router as ReturnType<typeof useRouter>;
    const behaviour = router.options.scrollBehavior;
    if (!behaviour) return;
    let settled = false;
    router.options.scrollBehavior = (to, from, saved) => {
      // Called for what it sets up besides the position it returns.
      const position = behaviour(to, from, saved);
      if (settled || from === START_LOCATION) return position;
      settled = true;
      return to.hash || saved ? position : false;
    };
  }
});
