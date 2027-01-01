import { defineNuxtPlugin, useAppConfig } from '#app';

/** The limit of `@nuxt/icon`. Any other one is from the site's app.config. */
const DEFAULT = 1500;

/**
 * Longer than Iconify itself takes to give up on an icon, which is up to 14
 * seconds. This only ends the wait for an answer that Iconify cannot read.
 */
const PRERENDER = 30_000;

export default defineNuxtPlugin(() => {
  if (!import.meta.prerender) return;

  // Undefined where a site switched `@nuxt/icon` off.
  const icon = useAppConfig().icon as { fetchTimeout?: number } | undefined;
  if (icon?.fetchTimeout === DEFAULT) icon.fetchTimeout = PRERENDER;
});
