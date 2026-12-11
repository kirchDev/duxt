import { fileURLToPath } from 'node:url';
import type { Nuxt } from '@nuxt/schema';

/** What a server answers at the root and a static export has to hold as files. */
export const STATIC_EXPORT_ROUTES = ['/llms.txt', '/llms-full.txt', '/rss.xml'];

/**
 * A static export holds the machine-readable files a server would answer.
 *
 * `llms.txt`, `llms-full.txt`, `rss.xml` and every page's `.md` are answered
 * by handlers, and Nitro's crawler follows a link only when its extension is
 * empty or `.json`: left to it, `nuxt generate` writes none of them while
 * every page links them, and a host that serves files has nothing to answer
 * with.
 *
 * So where the output is static — `nuxt generate` or a static preset — the
 * prerenderer is handed those routes and renders the handlers themselves:
 * the files are what a server returns, at the same URLs. A Node or Workers
 * build keeps answering at request time and is not touched.
 *
 * A file that cannot be written is a failed prerender route like any other,
 * so the site's `nitro.prerender.failOnError` decides what that does to the
 * build.
 */
export default function duxtStaticExport(_options: unknown, nuxt: Nuxt) {
  if (nuxt.options.dev) return;

  nuxt.hook('nitro:init', (nitro) => {
    if (!nitro.options.static) return;

    nitro.hooks.hook('prerender:routes', (routes) => {
      for (const route of STATIC_EXPORT_ROUTES) routes.add(route);
    });
    // The prerenderer is a Nitro of its own, created from this config. Its
    // plugin knows which pages serve Markdown: that is a question for the
    // database the handlers read, not for this build step.
    nitro.hooks.hook('prerender:config', (config) => {
      config.plugins = [
        ...(config.plugins ?? []),
        fileURLToPath(
          new URL('./runtime/static-export/plugin.ts', import.meta.url)
        )
      ];
    });
  });
}
