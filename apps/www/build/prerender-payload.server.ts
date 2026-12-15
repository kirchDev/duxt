export default defineNuxtPlugin((app) => {
  if (!import.meta.prerender) return;

  app.hook('app:rendered', () => {
    app.payload.prerenderedAt = 1;
  });
});
