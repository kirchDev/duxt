import { isNavigationFailure, NavigationFailureType } from 'vue-router';

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/**
 * Focus an element without moving the page: the position is the router's job.
 *
 * One that cannot take focus is made focusable from code only, which adds no
 * Tab stop, and is drawn without a ring, as the page title is.
 */
function focusInPlace(element?: HTMLElement | null) {
  if (!element) return false;
  if (element.contains(document.activeElement)) return true;
  element.focus({ preventScroll: true });
  if (document.activeElement === element) return true;
  element.tabIndex = -1;
  element.classList.add('outline-none');
  element.focus({ preventScroll: true });
  return document.activeElement === element;
}

/** Hit-tested, so an element under the sticky header is not in view. */
function startsInView(element: HTMLElement) {
  const { left, top } = element.getBoundingClientRect();
  return element.contains(document.elementFromPoint(left + 1, top + 1));
}

/** The first heading in view, or in a long section without one, the first element. */
function firstInView() {
  const find = (selector: string) =>
    [...document.querySelectorAll<HTMLElement>(`#duxt-main ${selector}`)].find(
      startsInView
    );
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
 * or the title, or after Back and Forward the first heading at the restored
 * place. A jump on the same page focuses its target and never the title. A
 * change of the query moves nothing.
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

  async function arrive() {
    const { traversed, loaded } = nuxtApp.$duxtArrival;
    const { path } = router.currentRoute.value;
    await loaded;
    await nuxtApp['~transitionPromise'];
    // Nuxt scrolls in the first frame.
    await frame();
    await frame();
    // Left again, or replaced by the page of a newer navigation.
    const now = router.currentRoute.value;
    if (!heading.value || now.path !== path) return;
    if (traversed && window.scrollY > 0) focusInPlace(firstInView());
    else if (!focusInPlace(target(now.hash))) focusInPlace(heading.value);
  }

  const navigated = !nuxtApp.isHydrating;
  onMounted(() => {
    if (navigated) void arrive();
  });
  // A page that stays mounted under a fixed page key. The route of one that is
  // being left does not change.
  watch(() => route.path, arrive);

  // A repeated jump to the same heading counts as a duplicate, and still scrolls.
  onScopeDispose(
    router.afterEach(async (to, from, failure) => {
      const jumped =
        !failure ||
        isNavigationFailure(failure, NavigationFailureType.duplicated);
      if (!jumped || !to.hash || to.path !== from.path) return;
      await nextTick();
      focusInPlace(target(to.hash));
    })
  );

  return heading;
}
