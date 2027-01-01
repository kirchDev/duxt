import { fileURLToPath } from 'node:url';
import type { Nuxt } from '@nuxt/schema';

/**
 * Has a prerendered page wait for its icons, unless the site set a limit.
 *
 * `@nuxt/icon` waits 1.5 seconds for an icon and then writes the page without
 * it. A reader should not wait longer for a server. A build renders several
 * pages at once while it loads its first icons, so they often take longer, and
 * Nuxt hands the empty result on to every page that uses the same icon.
 */
export default function duxtPrerenderIcons(_options: unknown, nuxt: Nuxt) {
  const { icon } = nuxt.options;
  if (icon && icon.fetchTimeout !== undefined) return;

  nuxt.options.plugins.push({
    src: fileURLToPath(
      new URL('./runtime/prerender-icons.ts', import.meta.url)
    ),
    mode: 'server'
  });
}
