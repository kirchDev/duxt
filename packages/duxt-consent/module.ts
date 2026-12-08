import type { Nuxt } from '@nuxt/schema';
import { readDuxtBuildConfig } from '@kirchdev/duxt/integration';

interface ConsentBuildConfig {
  legal?: { privacyPolicy?: string };
}

/** What the build has to say about the config, or undefined where it is complete. */
export const privacyPolicyWarning = (
  ...configs: (ConsentBuildConfig | undefined)[]
): string | undefined =>
  configs.some((config) => config?.legal?.privacyPolicy)
    ? undefined
    : '[duxt-consent] The consent banner links no privacy policy. Set `duxt.legal.privacyPolicy` in app.config.ts.';

export default function duxtConsent(_options: unknown, nuxt: Nuxt) {
  if (nuxt.options._prepare) return;

  const dirs = nuxt.options._layers
    .flatMap((entry) => [entry.config.rootDir, entry.config.srcDir])
    .filter(Boolean) as string[];

  const warning = privacyPolicyWarning(
    readDuxtBuildConfig(dirs) as ConsentBuildConfig | undefined,
    nuxt.options.appConfig.duxt as ConsentBuildConfig | undefined
  );
  if (warning) console.warn(warning);
}
