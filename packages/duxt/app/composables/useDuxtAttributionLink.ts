export function useDuxtAttributionLink(duxt: DuxtConfigResolved) {
  const site = useSiteConfig();
  const localeLink = useDuxtLink();

  return computed(() => {
    const homepage = duxt.layerHomepage;
    if (relativeSiteLink(homepage, site.url) !== homepage)
      return { to: localeLink('/'), external: false };

    return { to: homepage ?? duxt.layerRepository, external: true };
  });
}
