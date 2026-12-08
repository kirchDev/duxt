import type { Nuxt } from '@nuxt/schema';
import { readDuxtBuildConfig } from '@kirchdev/duxt/integration';

interface PostHogBuildConfig {
  posthog?: { mode?: string };
}

/** What the build has to say about a `consent` mode nothing can grant. */
export const consentWarning = (
  mode: string | undefined,
  hasBanner: boolean
): string | undefined =>
  mode === 'consent' && !hasBanner
    ? '[duxt-posthog] `mode: "consent"` keeps PostHog off until something asks the reader. Add `@kirchdev/duxt-consent` to `extends`, or connect a consent tool of your own with `useDuxtConsent`.'
    : undefined;

export default function duxtPostHog(_options: unknown, nuxt: Nuxt) {
  if (nuxt.options._prepare) return;

  const dirs = nuxt.options._layers
    .flatMap((entry) => [entry.config.rootDir, entry.config.srcDir])
    .filter(Boolean) as string[];
  // `app.config.ts` wins over `appConfig` in nuxt.config, as it does at runtime.
  const mode =
    (readDuxtBuildConfig(dirs) as PostHogBuildConfig | undefined)?.posthog
      ?.mode ??
    (nuxt.options.appConfig.duxt as PostHogBuildConfig | undefined)?.posthog
      ?.mode;

  const warning = consentWarning(mode, '@duxt-consent' in nuxt.options.alias);
  if (warning) console.warn(warning);
}
