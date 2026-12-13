export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('duxt:health:checks', (register) => {
    register('meilisearch', async (event, signal) => {
      const url = useRuntimeConfig(event).duxtMeilisearchHealth as string;
      try {
        const response = await fetch(url, { signal, redirect: 'error' });
        await response.body?.cancel();
        return response.ok
          ? { status: 'pass' }
          : { status: 'warn', reason: `HTTP ${response.status}` };
      } catch (error) {
        return { status: 'warn', reason: String(error) };
      }
    });
  });
});
