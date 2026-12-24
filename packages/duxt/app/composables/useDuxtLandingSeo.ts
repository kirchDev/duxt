import type { PageCollectionItemBase } from '@nuxt/content';

/** Website metadata for the default and authored landing pages. */
export function useDuxtLandingSeo(page?: Ref<PageCollectionItemBase | null>) {
  const duxt = useDuxtConfig();
  const title = () =>
    page?.value?.seo?.title || page?.value?.title || duxt.title;
  const description = () =>
    page?.value?.seo?.description ||
    page?.value?.description ||
    duxt.landing?.description;

  useSeoMeta({ title, description, ogType: 'website' });
  defineOgImage('Duxt', {
    title: page?.value ? title() : (duxt.landing?.headline ?? duxt.title),
    description: description(),
    site: duxt.title,
    version: duxt.version ?? '',
    ...duxtOgBrand(duxt),
    ...duxtOgDirection(useDuxtDirection().value)
  });
}
