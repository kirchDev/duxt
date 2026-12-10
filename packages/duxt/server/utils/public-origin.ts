import type { H3Event } from 'h3';

declare module 'h3' {
  interface H3EventContext {
    /** Set on every request of a static export's prerender, and nowhere else. */
    duxtStaticExport?: boolean;
  }
}

/**
 * The origin absolute links in a text export are written against.
 *
 * The site's configured URL — the one the canonicals and the sitemap use — and
 * the request's own origin only where none is configured, or in development,
 * where links have to point at the server the developer is looking at. Taken
 * from the request alone, a `Host` header decided every link in `llms.txt`,
 * `llms-full.txt` and the feed, which is harmless until anything caches the
 * response for the next reader.
 *
 * A STATIC EXPORT HAS NO SUCH FALLBACK. Its files are written once, on the
 * build host, and the request there is the prerenderer's own: so an export
 * without a configured URL fails and names the setting.
 */
export function duxtPublicOrigin(event: H3Event): string {
  const request = getRequestURL(event).origin;
  if (import.meta.dev) return request;

  const exported = event.context?.duxtStaticExport;
  const configured = getSiteConfig(event).url;

  try {
    if (configured) return new URL(configured).origin;
  } catch {
    // Reported below for an export; a server falls back to the request.
  }
  if (!exported) return request;

  throw createError({
    statusCode: 500,
    statusMessage:
      'duxt: a static export writes absolute links into llms.txt, ' +
      'llms-full.txt and rss.xml and needs the public URL of the site. ' +
      'Set i18n.baseUrl (or site.url) in nuxt.config, or NUXT_SITE_URL in ' +
      'the build.'
  });
}
