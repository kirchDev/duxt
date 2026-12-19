export default defineNitroPlugin((nitro) => {
  // Register this route during the negative render, after inventory is frozen.
  if (!import.meta.prerender || process.env.CI_SPLIT_REDIRECT_DISCOVERY !== '1')
    return;
  nitro.hooks.hook('request', (event) => {
    if (event.path === '/guide') {
      appendResponseHeader(event, 'x-nitro-prerender', '/probe/unplanned.json');
    }
  });
});
