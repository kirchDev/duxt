export function useDuxtAttributionLink(duxt: DuxtConfigResolved) {
  const site = useSiteConfig();
  const localeLink = useDuxtLink();
  const router = useRouter();

  /**
   * Nuxt keeps the scroll position when the path stays the same, so on the
   * start page the link itself has to go to the top.
   */
  function toTop(event: MouseEvent) {
    // The router prevents the default of every click it takes. The others open
    // another tab or window and leave this page where it is.
    if (!event.defaultPrevented) return;

    const bare = (path: string) => path.replace(/\/$/, '');
    if (bare(localeLink('/')!) === bare(router.currentRoute.value.path))
      window.scrollTo({ top: 0, behavior: 'instant' });
  }

  return computed(() => {
    const homepage = duxt.layerHomepage;
    if (relativeSiteLink(homepage, site.url) !== homepage)
      return { to: localeLink('/'), external: false, onClick: toTop };

    return { to: homepage ?? duxt.layerRepository, external: true };
  });
}
