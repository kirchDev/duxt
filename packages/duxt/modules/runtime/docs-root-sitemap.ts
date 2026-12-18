import { queryCollection } from '@nuxt/content/nitro';
import type { H3Event } from 'h3';
import { defineNitroPlugin } from 'nitropack/runtime';
import { duxtPublicPages } from '../../server/utils/llms-pages';
import { duxtLocaleSetup, duxtSources } from '../../server/utils/mcp-docs';
import { docsSearchPath } from '../../app/utils/deployment-links';
import { stripLocalePrefix } from '../../app/utils/locale-path';

export default defineNitroPlugin((nitro) => {
  // Nuxt registers root routes even when a locale's root document is missing.
  nitro.hooks.hook('sitemap:resolved', async ({ urls, event }) => {
    // Sitemap types its hook with H3 v2, while Nitro and Content use H3 v1.
    const request = event as unknown as H3Event;
    const setup = duxtLocaleSetup(request);
    const sources = duxtSources();
    const roots = await duxtPublicPages(
      setup,
      sources,
      sources.filter(({ prefix }) => !prefix),
      (collection) =>
        queryCollection(
          request,
          collection as Parameters<typeof queryCollection>[1]
        )
          .path('/')
          .select('path')
          .all()
    );
    const published = new Set(roots.map(({ path }) => path));
    const available = (href: string | URL) => {
      const path =
        new URL(href, 'http://localhost').pathname.replace(/\/+$/, '') || '/';
      const localPath = stripLocalePrefix(path, setup.codes);
      return (
        localPath !== docsSearchPath &&
        (localPath !== '/' || published.has(path))
      );
    };
    for (let index = urls.length - 1; index >= 0; index--) {
      const url = urls[index]!;
      if (!available(url.loc)) urls.splice(index, 1);
      else if (url.alternatives)
        url.alternatives = url.alternatives.filter(({ href }) =>
          available(href)
        );
    }
  });
});
