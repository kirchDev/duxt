// A link the prerenderer discovers mid-run, the way the crawler or Nuxt's
// `prerenderRoutes()` hands it one: through the `x-nitro-prerender` header of
// an HTML page it renders (#203, round 9). Prerender only — the shipped
// server never sends it.
export default defineNitroPlugin((nitroApp) => {
  if (!import.meta.prerender) return;
  nitroApp.hooks.hook('request', (event) => {
    if (event.path === '/php/scheduled')
      appendResponseHeader(event, 'x-nitro-prerender', '/crawled');
  });
});
