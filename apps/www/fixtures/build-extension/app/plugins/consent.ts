/**
 * `?fixture-consent` leaves `@kirchdev/duxt-consent` on for one page load.
 * Without it the tool is taken away again, so every other check sees the core
 * as a site without the layer does.
 */
export default defineNuxtPlugin({
  name: 'fixture-consent',
  enforce: 'post',
  setup() {
    if (!useRequestURL().searchParams.has('fixture-consent'))
      useDuxtConsent().connect(undefined as never);
  }
});
