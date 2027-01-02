import { isNavigationFailure, NavigationFailureType } from 'vue-router';

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Nuxt scrolls in the first frame at the latest. */
async function scrolled() {
  await frame();
  await frame();
}

/**
 * Focus an element without moving the page: the position is the router's job.
 *
 * One that cannot take focus is made focusable from code only, which adds no
 * Tab stop, and is drawn without a ring, as the page title is.
 */
function focusInPlace(element?: HTMLElement | null) {
  if (!element) return false;
  // The reader can leave an embedded page while its route is rendering.
  // Never take focus back from a control or dialog in the surrounding page.
  if (window.parent !== window && !document.hasFocus()) return false;
  if (element.contains(document.activeElement)) return true;
  element.focus({ preventScroll: true });
  if (document.activeElement === element) return true;
  element.tabIndex = -1;
  element.classList.add('outline-none');
  element.focus({ preventScroll: true });
  return document.activeElement === element;
}

/**
 * The first heading in view, or in a long section without one, the first element.
 *
 * Measured, not hit-tested: a menu that Back closes still covers the page here.
 * Elements that refuse focus are left out, or the page would keep none.
 */
function firstInView() {
  const start = barsEnd();
  const find = (selector: string) =>
    [
      ...document.querySelectorAll<HTMLElement>(
        `#duxt-main ${selector}:not([inert], [inert] *, :disabled)`
      )
    ].find((element) => {
      const { top } = element.getBoundingClientRect();
      return (
        top >= start &&
        top < window.innerHeight &&
        element.checkVisibility({ visibilityProperty: true })
      );
    });
  return find(':is(h1, h2, h3, h4, h5, h6)') ?? find('*');
}

/**
 * Move focus to where a client-side navigation took the reader.
 *
 * Vue Router replaces the view without touching focus, so after a sidebar click
 * the focus is still on the link that was left behind: a keyboard reader's next
 * Tab continues down the sidebar, and a screen reader is told nothing at all
 * about the page that just arrived. Focusing the `<h1>` puts both back at the
 * top of the new document.
 *
 * A page change is a change of the path. It focuses the heading the link named,
 * or the title. A jump on the same page focuses its target and never the title.
 * Back and Forward go to a position, not to a heading: they focus the first
 * heading at the restored place, or the title at the top. On the same page they
 * do so only when the address names no heading; one it names is a jump.
 * A change of only the query moves nothing.
 *
 * Not on the first paint. On a full load the focus is already at the start of
 * the document, and taking it would scroll past the header before the reader
 * has seen the page.
 *
 * The announcement is a separate job, done by `<NuxtRouteAnnouncer>` in
 * `app.vue`, which reads the new title into a live region.
 */
export function useDuxtPageFocus() {
  const heading = ref<HTMLElement | null>(null);
  if (import.meta.server) return heading;

  const nuxtApp = useNuxtApp();
  const route = useRoute();
  const router = useRouter();
  const target = (hash: string) => document.getElementById(hash.slice(1));
  const focusRestored = () =>
    focusInPlace(window.scrollY > 0 ? firstInView() : heading.value);

  async function arrive() {
    const { traversed, loaded } = nuxtApp.$duxtArrival;
    const { path, meta } = router.currentRoute.value;
    // The same page in the reader's language, which nobody navigated to.
    if (meta.duxtKeepsPlace) return;
    await loaded;
    await nuxtApp['~transitionPromise'];
    await scrolled();
    // Left again, or replaced by the page of a newer navigation.
    const now = router.currentRoute.value;
    if (!heading.value || now.path !== path) return;
    if (traversed) focusRestored();
    else if (!focusInPlace(target(now.hash))) focusInPlace(heading.value);
  }

  const navigated = !nuxtApp.isHydrating;
  onMounted(() => {
    if (navigated) void arrive();
  });
  // A page that stays mounted under a fixed page key. The route of one that is
  // being left does not change.
  watch(() => route.path, arrive);

  onScopeDispose(
    router.afterEach(async (to, from, failure) => {
      // A repeated jump to the same heading is a duplicate, and still scrolls.
      const repeated = isNavigationFailure(
        failure,
        NavigationFailureType.duplicated
      );
      if ((failure && !repeated) || to.path !== from.path) return;
      if (to.hash === from.hash && !repeated) return;
      if (to.hash) {
        await nextTick();
        focusInPlace(target(to.hash));
      } else if (nuxtApp.$duxtArrival.traversed) {
        await scrolled();
        // Left again, or gone back further.
        if (router.currentRoute.value !== to) return;
        focusRestored();
      }
    })
  );

  return heading;
}
