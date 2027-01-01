import type { Nuxt } from '@nuxt/schema';
import { readContentCache } from '../../../packages/duxt/build/content/content-cache';
import { localeSegments } from '../../../packages/duxt/modules/redirects';

/** The documentation's editions that are ahead of the release, best first. */
const UPCOMING = [
  { collection: 'docs_main', prefix: '/main' },
  // Only in the build the checks read, see `DUXT_DOCS_CHECKOUT`.
  { collection: 'docs_checkout', prefix: '/checkout' }
];

type Rule = { redirect: { to: string; statusCode: 302 }; prerender?: false };

/**
 * One rule per page only an upcoming edition has: its unprefixed URL leads
 * there.
 *
 * The navbar and the landing page are built from `main`, but an unprefixed
 * link opens the latest RELEASE, so a page added since then was a 404 until
 * the next one. Temporary (302), because the release that ships the page
 * takes the URL over, and the rule is gone with the build that reads it.
 */
export function unreleasedPageRules(
  pages: readonly { collection: string; path: string }[],
  locales: readonly string[],
  cloudflare = false
): Record<string, Rule> {
  const served = new Set(pages.map((page) => page.path));
  const rules: Record<string, Rule> = {};

  for (const { collection, prefix } of UPCOMING) {
    for (const page of pages) {
      if (page.collection !== collection) continue;
      if (!page.path.startsWith(`${prefix}/`)) continue;

      const from = page.path.slice(prefix.length);
      if (served.has(from)) continue;

      for (const locale of ['', ...locales.map((code) => `/${code}`)]) {
        rules[`${locale}${from}`] ??= {
          redirect: { to: `${locale}${page.path}`, statusCode: 302 },
          // The Workers crawl otherwise inherits prerender from /**.
          ...(cloudflare && { prerender: false })
        };
      }
    }
  }

  return rules;
}

export default function wwwUnreleasedPages(_options: unknown, nuxt: Nuxt) {
  // The same moment the layer adds its own redirects: Content has filled its
  // cache, and Nitro has not read the route rules yet.
  nuxt.hook('nitro:config', (nitro) => {
    const pages = readContentCache(
      nuxt,
      [
        'docs',
        'docs_releases',
        ...UPCOMING.map(({ collection }) => collection)
      ],
      false,
      { shared: true }
    );
    // Without the release there is nothing to compare with.
    if (!pages?.some((page) => page.collection === 'docs')) return;

    // A rule already there wins: a released page's own `redirectFrom`.
    nitro.routeRules = {
      ...unreleasedPageRules(
        pages,
        localeSegments(nuxt),
        process.env.NITRO_PRESET?.startsWith('cloudflare')
      ),
      ...nitro.routeRules
    };
  });
}
