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
   * PostHog project. `consent` loads PostHog once the reader agreed, and needs
   * something that asks: `@kirchdev/duxt-consent`. `always` sets cookies without
   * asking.
   */
  mode?: 'cookieless' | 'consent' | 'always';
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
  if (
    !['cookieless', 'consent', 'always'].includes(options.mode ?? 'cookieless')
  )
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

/** The part of every name PostHog stores under that stands for this project. */
const storageName = (options: DuxtPostHogOptions) =>
  options.config?.persistence_name || options.key || '';

/**
 * What PostHog keeps in the reader's browser, read from the options it is
 * given, so the banner names what really happens.
 */
export function duxtPostHogCookies(
  options: DuxtPostHogOptions
): DuxtConsentCookie[] {
  const { config = {} } = options;
  const persistence = (
    config.persistence ?? 'localStorage+cookie'
  ).toLowerCase();
  if (
    config.disable_persistence ||
    config.cookieless_mode === 'always' ||
    persistence === 'memory'
  )
    return [];

  const name = config.persistence_name
    ? `ph_${config.persistence_name}`
    : `ph_${options.key}_posthog`;
  const session = `ph_${storageName(options)}`;

  return [
    ...(persistence.includes('cookie')
      ? [
          {
            name,
            type: 'cookie' as const,
            lifetime: (config.cookie_expiration ?? 365) * 86_400 || 'session'
          } satisfies DuxtConsentCookie
        ]
      : []),
    ...(persistence.includes('localstorage')
      ? [{ name, type: 'storage' as const, lifetime: 'unlimited' as const }]
      : []),
    // PostHog keeps the session apart, whatever `persistence` says.
    ...[
      name,
      `${session}_window_id`,
      `${session}_primary_window_exists`,
      `${session}_session_registered_properties`
    ].map((name) => ({
      name,
      type: 'storage' as const,
      lifetime: 'session' as const
    }))
  ];
}

/** PostHog as the reader is asked about it. */
export function duxtPostHogService(
  options: DuxtPostHogOptions
): DuxtConsentService {
  return {
    id: 'posthog',
    name: 'PostHog',
    purpose: 'analytics',
    // `apiHost` alone is a server of the site's own: PostHog receives nothing.
    provider: options.region
      ? 'PostHog Inc. (USA)'
      : 'duxt.posthog.provider.self',
    description:
      options.region === 'eu'
        ? 'duxt.posthog.description.eu'
        : options.region === 'us'
          ? 'duxt.posthog.description.us'
          : 'duxt.posthog.description.self',
    cookies: duxtPostHogCookies(options)
  };
}

/** Whether a cookie or a storage key belongs to this PostHog project. */
export function isDuxtPostHogKey(
  key: string,
  options: DuxtPostHogOptions
): boolean {
  const names = [options.key, options.config?.persistence_name];
  return names.some(
    (name) =>
      name &&
      (key.startsWith(`ph_${name}`) || key === `__ph_opt_in_out_${name}`)
  );
}

/**
 * Every domain a cookie of this host may be set for. PostHog shares its cookie
 * between subdomains, and a cookie is only deleted on the domain it was set for.
 */
export function cookieDomains(hostname: string): (string | undefined)[] {
  const labels = hostname.split('.');
  return [
    undefined,
    ...labels.slice(0, -1).map((_, index) => labels.slice(index).join('.'))
  ];
}

/** Delete what PostHog stored for this project, whether or not it is loaded. */
export function forgetDuxtPostHog(options: DuxtPostHogOptions): void {
  for (const entry of document.cookie.split('; ')) {
    const name = entry.split('=')[0]!;
    if (!isDuxtPostHogKey(name, options)) continue;
    for (const domain of cookieDomains(window.location.hostname))
      document.cookie = `${name}=; path=/; max-age=0${domain ? `; domain=${domain}` : ''}`;
  }

  for (const storage of ['localStorage', 'sessionStorage'] as const) {
    try {
      for (const key of Object.keys(window[storage]))
        if (isDuxtPostHogKey(key, options)) window[storage].removeItem(key);
    } catch {
      // A browser that blocks its storage has kept nothing in it.
    }
  }
}
