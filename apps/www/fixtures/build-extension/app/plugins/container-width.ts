/**
 * `?fixture-container=default` puts the layer's own container width back for
 * one request (#200). duxt.app sets `--duxt-container-width: none` in its
 * `brand.css`; the checks measure the default as well, and a stylesheet cannot
 * be swapped per request — an inline value on <html> outranks it for exactly
 * that page. Check builds only: this layer never reaches the Workers deploy.
 */
export default defineNuxtPlugin(() => {
  const route = useRoute();
  if (route.query['fixture-container'] !== 'default') return;
  useHead({ htmlAttrs: { style: '--duxt-container-width: 90rem' } });
});
