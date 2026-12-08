import type { PostHog } from 'posthog-js';
import { sourcesForRoute } from '@kirchdev/duxt/sources-resolve';
import { duxtAnalyticsContext, emitDuxtAnalytics } from '@duxt/utils/analytics';
import { localeCodesOf, stripLocalePrefix } from '@duxt/utils/locale-path';
import {
  duxtPostHogConfig,
  duxtPostHogContext,
  duxtPostHogEvent,
  duxtPostHogProblem,
  duxtPostHogService,
  forgetDuxtPostHog
} from '../utils/posthog';

/**
 * duxt's events and the page views, sent to PostHog.
 *
 * After Nuxt's own plugins, whose router and head it needs, and before all
 * others: the site's `duxt.analytics.track` is wrapped here, and the theme
 * reads the config once.
 */
export default defineNuxtPlugin({
  name: 'duxt-posthog',
  order: -15,
  setup(nuxtApp) {
    const duxt = useAppConfig().duxt as unknown as DuxtConfig | undefined;
    const options = duxt?.posthog;
    if (!duxt || !options?.key) return;

    const problem = duxtPostHogProblem(options);
    if (problem) {
      console.warn(`[duxt-posthog] Nothing is sent: ${problem}.`);
      return;
    }

    const load = () =>
      useScriptPostHog({
        apiKey: options.key!,
        region: options.region,
        apiHost: options.apiHost,
        config: duxtPostHogConfig(options, window.location.origin)
      });

    const consent = useDuxtConsent();
    const allowed = () =>
      options.mode !== 'consent' || consent.allowed('posthog') === true;
    let script: ReturnType<typeof load> | undefined;

    // Nuxt Scripts queues calls until PostHog has loaded, so nothing may reach
    // it before the reader agreed: what happened until then is dropped.
    const capture = (name: string, properties: Record<string, unknown>) => {
      if (allowed()) script?.proxy.posthog.capture(name, properties);
    };

    if (options.mode === 'consent') {
      consent.register(duxtPostHogService(options));
      watch(
        () => consent.allowed('posthog'),
        (answer) => {
          if (answer) {
            void nuxtApp.runWithContext(() => (script ??= load()));
            return;
          }
          // Loaded code cannot be unloaded. It is told to stop and to store
          // nothing, so that leaving the page writes nothing back, and the
          // reload is rid of it.
          if (script)
            (window as { posthog?: PostHog }).posthog?.set_config({
              disable_persistence: true,
              opt_out_capturing_by_default: true
            });
          if (script || answer === false) forgetDuxtPostHog(options);
          if (script) window.location.reload();
        },
        { immediate: true }
      );
    } else script = load();

    const own = duxt.analytics?.track;
    duxt.analytics = {
      ...duxt.analytics,
      track(event) {
        emitDuxtAnalytics((event) => {
          const { name, properties } = duxtPostHogEvent(
            event,
            options.searchTerms
          );
          capture(name, properties);
        }, event);
        return own?.(event);
      }
    };

    let last: string | undefined;
    const route = useRoute();
    useScriptEventPage(({ title }) => {
      // A fragment or a query is the same page, and so is a title that changed.
      if (route.path === last) return;
      last = route.path;

      const i18n = nuxtApp.$i18n as unknown as {
        locale: { value: string };
        locales: { value: (string | { code: string })[] };
        fallbackLocale?: { value?: string | string[] };
      };
      const locale = i18n.locale.value;
      const path = stripLocalePrefix(
        route.path,
        localeCodesOf(i18n.locales.value)
      );
      const [source] = sourcesForRoute(
        path,
        locale,
        duxt.resolvedSources ?? [],
        i18n.fallbackLocale?.value
      );

      // The URL and the title as they are now: PostHog may still be loading
      // and would otherwise read them off a page the reader went to since.
      capture('$pageview', {
        $current_url: `${window.location.origin}${route.path}`,
        $pathname: route.path,
        title,
        ...duxtPostHogContext(duxtAnalyticsContext(path, locale, source))
      });
    });
  }
});
