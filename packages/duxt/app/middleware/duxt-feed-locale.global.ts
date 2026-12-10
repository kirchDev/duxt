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
export default defineNuxtRouteMiddleware(async (to) => {
  const nuxt = useNuxtApp();
  const i18n = nuxt.$i18n;
  if (i18n.strategy !== 'no_prefix') return;

  const section = useAppConfig().duxt?.feed?.path;
  if (!section) return;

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
    if (locale) {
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
