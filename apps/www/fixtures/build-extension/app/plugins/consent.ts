/**
 * Keep the consent tool for configured analytics and opt-in fixture pages.
 * Other fixture pages exercise the core without a consent tool.
 */
export default defineNuxtPlugin({
  name: 'fixture-consent',
  enforce: 'post',
  setup() {
    const query = useRequestURL().searchParams;
    if (query.has('fixture-consent')) return;

    // The PostHog fixture sets app config only in the browser. Read its mode
    // from the request so the server and client keep the same footer.
    const fixtureMode = query.get('fixture-posthog');
    // The landing preview removes PostHog on the client. Keep the server's
    // decision about the footer link so the embedded guide hydrates intact.
    const configured = useState('fixture-consent-configured', () => {
      const duxt = useAppConfig().duxt as DuxtConfig | undefined;
      return Boolean(duxt?.posthog?.key);
    });
    const keepConsent = fixtureMode
      ? fixtureMode === 'consent'
      : configured.value;
    if (!keepConsent) useDuxtConsent().connect(undefined as never);
  }
});
