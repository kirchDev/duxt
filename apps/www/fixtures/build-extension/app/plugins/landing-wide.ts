/**
 * `?fixture-landing=wide` turns on `duxt.landing.wide` for one request (#222),
 * so the checks measure the landing page both ways on the one build. duxt.app
 * leaves it off. Nuxt clones the app config per request on the server, so the
 * change never reaches another reader. Check builds only: this layer never
 * reaches the Workers deploy.
 */
export default defineNuxtPlugin(() => {
  const route = useRoute();
  if (route.query['fixture-landing'] !== 'wide') return;
  const config = useAppConfig() as { duxt?: { landing?: { wide?: boolean } } };
  config.duxt ??= {};
  config.duxt.landing = { ...config.duxt.landing, wide: true };
});
