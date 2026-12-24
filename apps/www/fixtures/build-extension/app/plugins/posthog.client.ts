/**
 * `?fixture-posthog=<mode>` turns `@kirchdev/duxt-posthog` on for one page
 * load, against a path of this server the check answers itself. Without it the
 * layer has no key, which is how every other check sees it. The page `/create`
 * frames has no query of its own and follows the one around it.
 */
export default defineNuxtPlugin({
  name: 'fixture-posthog',
  order: -17,
  setup() {
    const framed = window.frameElement?.closest('[data-create-preview]');
    const { location } = framed ? window.parent : window;
    const query = new URLSearchParams(location.search);
    const mode = query.get('fixture-posthog');
    if (!mode) return;

    const duxt = useAppConfig().duxt as unknown as Record<string, unknown>;
    duxt.analytics = {
      track: (event: { name: string }) => {
        const seen = window as unknown as { fixtureTracked?: string[] };
        (seen.fixtureTracked ??= []).push(event.name);
      }
    };
    duxt.posthog = {
      key: 'phc_fixture',
      region: 'eu',
      apiHost: '/posthog-fixture',
      mode,
      searchTerms: query.has('terms'),
      // Readable bodies, and a headless browser is not taken for a bot.
      config: { disable_compression: true, opt_out_useragent_filter: true }
    };
  }
});
