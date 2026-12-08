/**
 * `?fixture-container=90rem` sets the centred width, and `=none` writes the
 * default out as a site may, for one request (#200, #269). A stylesheet cannot
 * be swapped per request — an inline value on <html> outranks it for exactly
 * that page. Check builds only: this layer never reaches the Workers deploy.
 */
export default defineNuxtPlugin(() => {
  const route = useRoute();
  const width = route.query['fixture-container'];
  if (width !== '90rem' && width !== 'none') return;
  useHead({ htmlAttrs: { style: `--duxt-container-width: ${width}` } });
});
