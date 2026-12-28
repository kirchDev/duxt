import { defineNitroPlugin } from 'nitropack/runtime';

export default defineNitroPlugin((nitro) => {
  // Sitemap lists alternates as it meets the routes, which differs per build.
  nitro.hooks.hook('sitemap:resolved', ({ urls }) => {
    for (const url of urls) {
      url.alternatives?.sort((left, right) =>
        left.hreflang.localeCompare(right.hreflang)
      );
    }
  });
});
