import { toValue } from 'vue';

/** An entry of the site config stack, as `nuxt-site-config` keeps it. */
interface SiteConfigEntry {
  url?: unknown;
  _priority?: number;
}

/**
 * The origin the site was configured with, or an empty string.
 *
 * `useSiteConfig().url` cannot answer this while prerendering: without a
 * `baseUrl`, i18n offers the prerenderer's own origin, which outranks a
 * `site.url`. So the entries are read by priority and that origin is skipped.
 */
export function duxtConfiguredOrigin(
  entries: readonly SiteConfigEntry[] | undefined,
  request: URL
): string {
  let origin = '';
  const ascending = [...(entries ?? [])].sort(
    (a, b) => (a._priority ?? 0) - (b._priority ?? 0)
  );
  for (const { url } of ascending) {
    const value = String(toValue(url) ?? '');
    const absolute = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    if (!value || !URL.canParse(absolute)) continue;
    const candidate = new URL(absolute);
    if (candidate.host !== request.host) origin = candidate.origin;
  }
  return origin;
}
