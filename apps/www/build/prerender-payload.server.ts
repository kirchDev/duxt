export default defineNuxtPlugin((app) => {
  if (!import.meta.prerender) return;

  app.hook('app:rendered', () => {
    app.payload.prerenderedAt = 1;
    // Async data handlers may finish in a different order on every render.
    const data = app.payload.data;
    app.payload.data = Object.fromEntries(
      Object.keys(data)
        .sort()
        .map((key) => [key, data[key]])
    );
  });
});
