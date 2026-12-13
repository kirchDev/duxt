export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('duxt:health:checks', (register) => {
    register('typesense', async (event, signal) => {
      const url = useRuntimeConfig(event).duxtTypesenseHealth as string;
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
