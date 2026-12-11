/**
 * The path the DOCUMENTATION is at, as opposed to the one the browser shows.
 *
 * The two differ by the locale segment. Read `stripLocalePrefix` for why every
 * content lookup wants this one rather than `route.path`.
 */
export function useDuxtPath() {
  const route = useRoute();
  const { locales } = useI18n();

  const codes = computed(() => localeCodesOf(locales.value));

  return computed(() => stripLocalePrefix(route.path, codes.value));
}

/**
 * Where the ROUTER is — the destination of a navigation still rendering.
 *
 * `useDuxtPath` follows the route the calling component is rendered for, and a
 * layout and the page it holds see a navigation at different moments. For one
 * tick the header can still ask about the page being left, after Nuxt has
 * already released that page's data. A lookup run for that path in the browser
 * answers nothing anybody reads and pays for every collection it touches; this
 * is what tells such a lookup apart from one for the page arriving.
 */
export function useDuxtRouterPath() {
  const router = useRouter();
  const { locales } = useI18n();

  const codes = computed(() => localeCodesOf(locales.value));

  return computed(() =>
    stripLocalePrefix(router.currentRoute.value.path, codes.value)
  );
}

/**
 * Every link `useDuxtLink` localised on a production server, by locale and path.
 *
 * The answer depends on the locale and the route table alone, and a server's
 * route table is the same for every request. Resolving it scans the routes one
 * by one, and every page links the whole navigation: about a tenth of every
 * prerendered page was spent answering the same questions again. Development
 * resolves every time, because its routes change under it. The bound only
 * keeps a long-lived server's memory flat; a site's links are far fewer.
 */
const SERVER_LINKS_LIMIT = 50_000;
const serverLinks =
  import.meta.server && !import.meta.dev
    ? new Map<string, string>()
    : undefined;

/**
 * The counterpart: a documentation path, written back out as a link the
 * current locale can be reached at.
 *
 * Only paths are localised. An absolute URL, a mail link or a bare hash passes
 * through untouched, so the same helper serves the navbar's external entries
 * and the sidebar's internal ones without either side special-casing the other.
 */
export function useDuxtLink() {
  const localePath = useLocalePath();
  const { locale } = useI18n();
  const router = useRouter();
  const route = useRoute();
  const contentPath = useDuxtPath();

  /**
   * Nuxt gives every redirect rule a route without a name, and `localePath`
   * returns such a path as it got it: a German link to a moved page opened the
   * English one. The rules exist per locale, so the locale's root goes in
   * front, as it does for every other page. The layer drops those routes for
   * its own redirects (`withoutRedirectStubs`); a site's own rules keep them.
   */
  const resolve = (path: string) => {
    const localised = localePath(path);
    const root = localePath('/').replace(/\/$/, '');
    if (localised !== path || !root || isInside(path, root)) return localised;

    return router.resolve(`${root}${path}`).name ? path : `${root}${path}`;
  };

  const localise = (path: string) => {
    if (route.meta.duxtFeedLocale && path === contentPath.value)
      return route.path;
    if (!serverLinks) return resolve(path);

    const key = `${locale.value}\u0000${path}`;
    let answer = serverLinks.get(key);
    if (answer === undefined) {
      answer = resolve(path);
      if (serverLinks.size >= SERVER_LINKS_LIMIT) serverLinks.clear();
      serverLinks.set(key, answer);
    }
    return answer;
  };

  return (to?: string) => {
    if (!to?.startsWith('/')) return to;
    // A root server route has no locale variant — see `isMachineRoute`.
    if (isMachineRoute(to)) return to;

    // localePath resolves a route, and a trailing anchor is not part of one.
    // Split it off and put it back, so a sidebar entry pointing at a heading
    // keeps pointing at that heading.
    const [path, hash] = to.split('#');
    const localised = localise(path!);

    return hash ? `${localised}#${hash}` : localised;
  };
}
