/** `?fixture-toc=off` sets `duxt.toc.enabled: false` for one request. */
export default defineNuxtPlugin(() => {
  const { duxt } = useAppConfig();
  if (!duxt || useRoute().query['fixture-toc'] !== 'off') return;
  duxt.toc = { ...duxt.toc, enabled: false };
});
