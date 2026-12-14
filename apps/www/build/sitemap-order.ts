export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('sitemap:resolved', ({ urls }) => {
    for (const url of urls) {
      url.alternatives?.sort((left, right) =>
        left.hreflang.localeCompare(right.hreflang)
      );
    }
  });
});
