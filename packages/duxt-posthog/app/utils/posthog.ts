import type { CaptureResult, PostHogConfig } from 'posthog-js';

export interface DuxtPostHogOptions {
  /** The project's API key. Nothing loads without one. */
  key?: string;
  /** PostHog's cloud. With `apiHost`, the cloud a proxy of yours stands before. */
  region?: 'eu' | 'us';
  /** A self-hosted PostHog or, with `region`, your own proxy: a URL or a path. */
  apiHost?: string;
  /**
   * `cookieless` stores nothing in the browser and has to be turned on in the
   * PostHog project. `always` sets cookies without asking.
   */
  mode?: 'cookieless' | 'always';
  /** Send the terms readers search for. Off: a reader may type anything. */
  searchTerms?: boolean;
  /** PostHog's own options, over the ones this layer sets. */
  config?: Partial<PostHogConfig>;
}

/** Why a configured layer stays off, or undefined where it can run. */
export function duxtPostHogProblem(
  options: DuxtPostHogOptions
): string | undefined {
  if (!options.region && !options.apiHost)
    return 'set `region` to `eu` or `us`, or `apiHost` for your own server';
  if (options.region && !['eu', 'us'].includes(options.region))
    return `unknown region \`${options.region}\``;
  if (!['cookieless', 'always'].includes(options.mode ?? 'cookieless'))
    return `unknown mode \`${options.mode}\``;
  return undefined;
}

/** A URL of this site without its query and fragment, anything else as it is. */
function withoutQuery(value: unknown, origin: string): unknown {
  return typeof value === 'string' &&
    (value === origin || value.startsWith(`${origin}/`))
    ? value.split(/[?#]/)[0]
    : value;
}

/**
 * Take the query and the fragment off every URL of this site PostHog adds by
 * itself. duxt never reports them: a search term or a token may be in there.
 */
export function stripOwnQueries(origin: string) {
  const strip = (
    properties: Record<string, unknown>
  ): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(properties).map(([key, value]) => [
        key,
        (key === '$set' || key === '$set_once') && value
          ? strip(value as Record<string, unknown>)
          : withoutQuery(value, origin)
      ])
    );

  return (event: CaptureResult | null): CaptureResult | null =>
    event && {
      ...event,
      properties: strip(event.properties),
      ...(event.$set ? { $set: strip(event.$set) } : {}),
      ...(event.$set_once ? { $set_once: strip(event.$set_once) } : {})
    };
}

/**
 * What `posthog.init` is given: only the events this layer sends. Everything
 * PostHog collects by itself, or loads because its project settings say so, is
 * off until the site's `config` turns it on.
 */
export function duxtPostHogConfig(
  options: DuxtPostHogOptions,
  origin: string
): Partial<PostHogConfig> {
  const { before_send: own, ...config } = options.config ?? {};

  return {
    autocapture: false,
    rageclick: false,
    capture_pageview: false,
    capture_pageleave: false,
    capture_performance: false,
    capture_heatmaps: false,
    capture_dead_clicks: false,
    capture_exceptions: false,
    disable_session_recording: true,
    disable_surveys: true,
    disable_product_tours: true,
    disable_conversations: true,
    disable_external_dependency_loading: true,
    advanced_disable_flags: true,
    // A proxy receives the events, PostHog's app still lives in its cloud.
    ...(options.apiHost && options.region
      ? { ui_host: `https://${options.region}.posthog.com` }
      : {}),
    ...config,
    before_send: [stripOwnQueries(origin), ...(own ? [own].flat() : [])],
    // Last, so `config` cannot turn the mode into something it does not say.
    ...((options.mode ?? 'cookieless') === 'cookieless'
      ? {
          cookieless_mode: 'always' as const,
          person_profiles: 'never' as const
        }
      : {})
  };
}

/** One of duxt's events as PostHog gets it: `search-result` is `duxt_search_result`. */
export function duxtPostHogEvent(
  event: DuxtAnalyticsEvent,
  searchTerms = false
): { name: string; properties: Record<string, unknown> } {
  const { name, context, ...rest } = event;
  const properties: Record<string, unknown> = { ...rest };
  if (!searchTerms) delete properties.query;

  return {
    name: `duxt_${name.replaceAll('-', '_')}`,
    properties: { ...properties, ...duxtPostHogContext(context) }
  };
}

/** Where the reader is. Prefixed, because an API request has a `path` too. */
export const duxtPostHogContext = (context: DuxtAnalyticsContext) => ({
  docs_path: context.path,
  docs_locale: context.locale,
  ...(context.source ? { docs_source: context.source } : {}),
  ...(context.version ? { docs_version: context.version } : {})
});
