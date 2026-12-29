import { splitLocalePath } from '../utils/locale-path';

async function isLinkedByFeed(path: string) {
  const paths = useState<Set<string>>('duxt:static-feed-paths');
  if (!paths.value) {
    try {
      const rss = await $fetch<string>('/rss.xml', { responseType: 'text' });
      const feed = new DOMParser().parseFromString(rss, 'application/xml');
      paths.value = new Set(
        Array.from(
          feed.querySelectorAll('item > link'),
          (link) => new URL(link.textContent!).pathname
        )
      );
    } catch {
      // The site's prerender policy can allow a missing export.
      return false;
    }
  }
  return paths.value.has(path.replace(/\/+$/, '') || '/');
}

/** Use the language in a feed permalink even when i18n leaves URLs unprefixed. */
export default defineNuxtRouteMiddleware(async (to, from) => {
  const nuxt = useNuxtApp();
  const i18n = nuxt.$i18n;
  if (i18n.strategy !== 'no_prefix') return;

  const section = useAppConfig().duxt?.feed?.path;
  if (!section) return;

  // A heading or a query of the page on screen opens no link of the feed, so
  // the language its reader chose there stays.
  if (import.meta.client && !nuxt.isHydrating && to.path === from.path) {
    to.meta.duxtFeedLocale = from.meta.duxtFeedLocale;
    return;
  }

  const { locale: prefix, path } = splitLocalePath(
    to.path,
    i18n.localeCodes.value
  );
  const candidate = prefix !== i18n.defaultLocale && path.startsWith(section);
  const initialPermalink = useState<boolean>('duxt:static-feed-permalink');

  if (import.meta.server) {
    const isStaticFeedPermalink =
      useRequestEvent()?.context.duxtIsStaticFeedPermalink;
    if (isStaticFeedPermalink)
      initialPermalink.value = candidate && (await isStaticFeedPermalink());
  }

  const isStaticExport = initialPermalink.value !== undefined;
  let linked = initialPermalink.value;
  if (import.meta.client && isStaticExport && !nuxt.isHydrating)
    linked = candidate && (await isLinkedByFeed(to.path));

  let locale = candidate ? prefix : undefined;
  if (isStaticExport) {
    locale = linked
      ? (prefix ??
        i18n.localeCodes.value.find((code) => code === i18n.defaultLocale))
      : undefined;
  }
  if (prefix && locale === prefix) to.meta.duxtFeedLocale = prefix;

  if (import.meta.client && isStaticExport) {
    const readerLocale = useState<typeof i18n.locale.value | undefined>(
      'duxt:feed-reader-locale'
    );
    const chosenLocale = useState<typeof readerLocale.value>(
      'duxt:feed-chosen-locale'
    );
    // `setLocale` calls this hook, and so does the change that
    // `reader-locale.client.ts` makes by itself, which is no choice. Setting the
    // language of a link below does not.
    if (nuxt.isHydrating)
      nuxt.hook('i18n:localeSwitched', ({ newLocale }) => {
        if (!nuxt.$duxtReader.changing) chosenLocale.value = newLocale;
      });

    // A link that names no language leaves the reader the one they chose.
    if (chosenLocale.value && !to.meta.duxtFeedLocale) {
      locale = chosenLocale.value;
    } else if (locale) {
      readerLocale.value ??= i18n.locale.value;
    } else {
      locale = readerLocale.value;
      readerLocale.value = undefined;
    }
  }

  if (locale && i18n.locale.value !== locale) {
    await i18n.loadLocaleMessages(locale);
    i18n.locale.value = locale;
  }
});
