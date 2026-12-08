import type { DuxtPostHogOptions } from '../utils/posthog';

declare global {
  interface DuxtConfig {
    /** PostHog, from `@kirchdev/duxt-posthog`. Off without a `key`. */
    posthog?: DuxtPostHogOptions;
  }
}

export {};
