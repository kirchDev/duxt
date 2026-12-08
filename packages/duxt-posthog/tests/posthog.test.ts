import type { CaptureResult } from 'posthog-js';
import { expect, it, vi } from 'vitest';
import {
  cookieDomains,
  duxtPostHogConfig,
  duxtPostHogCookies,
  duxtPostHogEvent,
  duxtPostHogProblem,
  duxtPostHogService,
  isDuxtPostHogKey,
  stripOwnQueries,
  type DuxtPostHogOptions
} from '../app/utils/posthog';

vi.mock('@kirchdev/duxt/integration', () => ({ readDuxtBuildConfig: vi.fn() }));
const { consentWarning } = await import('../module');

const origin = 'https://docs.example.com';
const context = { path: '/guide', locale: 'de-DE', version: 'v2' };

it('runs only where it knows the server and the mode', () => {
  expect(duxtPostHogProblem({ region: 'eu' })).toBeUndefined();
  expect(
    duxtPostHogProblem({ apiHost: 'https://ph.example.com', mode: 'always' })
  ).toBeUndefined();
  expect(duxtPostHogProblem({})).toMatch(/region/);
  expect(duxtPostHogProblem({ region: 'asia' as never })).toMatch(/asia/);
  expect(duxtPostHogProblem({ region: 'eu', mode: 'consent' })).toBeUndefined();
  expect(duxtPostHogProblem({ region: 'eu', mode: 'never' as never })).toMatch(
    /never/
  );
});

it('is cookieless by default, whatever the passed options say', () => {
  const config = duxtPostHogConfig(
    { config: { cookieless_mode: 'on_reject', person_profiles: 'always' } },
    origin
  );
  expect(config.cookieless_mode).toBe('always');
  expect(config.person_profiles).toBe('never');
  expect(
    duxtPostHogConfig({ mode: 'always' }, origin).cookieless_mode
  ).toBeUndefined();
});

it('collects nothing by itself until the site turns it on', () => {
  expect(duxtPostHogConfig({}, origin)).toMatchObject({
    autocapture: false,
    capture_pageview: false,
    disable_session_recording: true,
    advanced_disable_flags: true
  });
  expect(
    duxtPostHogConfig({ config: { autocapture: true } }, origin).autocapture
  ).toBe(true);
});

it('names the PostHog cloud behind a proxy, not for a self-hosted server', () => {
  expect(
    duxtPostHogConfig({ apiHost: '/ingest', region: 'eu' }, origin).ui_host
  ).toBe('https://eu.posthog.com');
  expect(
    duxtPostHogConfig({ apiHost: 'https://ph.example.com' }, origin).ui_host
  ).toBeUndefined();
});

it('sends search terms only when asked to', () => {
  const event = {
    name: 'search-result',
    query: 'secret',
    rank: 2,
    to: '/guide',
    context
  } as const;
  expect(duxtPostHogEvent(event)).toEqual({
    name: 'duxt_search_result',
    properties: {
      rank: 2,
      to: '/guide',
      docs_path: '/guide',
      docs_locale: 'de-DE',
      docs_version: 'v2'
    }
  });
  expect(duxtPostHogEvent(event, true).properties.query).toBe('secret');
});

it("keeps an API request's path beside the page's", () => {
  expect(
    duxtPostHogEvent({
      name: 'api-request',
      method: 'GET',
      path: '/pets/{id}',
      outcome: 'failed',
      duration: 5,
      context
    }).properties
  ).toMatchObject({ path: '/pets/{id}', docs_path: '/guide' });
});

it('strips the query and fragment off this site, and off nothing else', () => {
  const strip = stripOwnQueries(origin);
  const event = strip({
    uuid: '1',
    event: '$pageview',
    properties: {
      $current_url: `${origin}/guide?token=1#part`,
      $referrer: 'https://example.org/?q=duxt',
      other: `${origin}.evil.example/?a=1`,
      $set_once: { $initial_current_url: `${origin}/?token=1` }
    }
  } as unknown as CaptureResult);
  expect(event?.properties).toEqual({
    $current_url: `${origin}/guide`,
    $referrer: 'https://example.org/?q=duxt',
    other: `${origin}.evil.example/?a=1`,
    $set_once: { $initial_current_url: `${origin}/` }
  });
  expect(strip(null)).toBeNull();
});

it("runs the site's own filter after the layer's", () => {
  const own = (event: CaptureResult | null) => event;
  const { before_send } = duxtPostHogConfig(
    { config: { before_send: own } },
    origin
  );
  expect(before_send).toHaveLength(2);
  expect((before_send as unknown[])[1]).toBe(own);
});

it('names the cookies the options really lead to', () => {
  const stored = (config: DuxtPostHogOptions['config']) =>
    duxtPostHogCookies({ key: 'phc_1', config }).map(
      ({ name, type, lifetime }) => `${name} ${type} ${lifetime}`
    );
  const session = [
    'ph_phc_1_posthog storage session',
    'ph_phc_1_window_id storage session',
    'ph_phc_1_primary_window_exists storage session',
    'ph_phc_1_session_registered_properties storage session'
  ];
  expect(stored(undefined)).toEqual([
    `ph_phc_1_posthog cookie ${365 * 86_400}`,
    'ph_phc_1_posthog storage unlimited',
    ...session
  ]);
  expect(stored({ persistence: 'cookie', cookie_expiration: 30 })).toEqual([
    `ph_phc_1_posthog cookie ${30 * 86_400}`,
    ...session
  ]);
  expect(stored({ persistence_name: 'docs' })[0]).toMatch(/^ph_docs cookie/);
  expect(stored({ persistence: 'memory' })).toEqual([]);
  expect(stored({ disable_persistence: true })).toEqual([]);
});

it('names who receives the data', () => {
  const provider = (options: DuxtPostHogOptions) =>
    duxtPostHogService({ key: 'phc_1', ...options }).provider;
  expect(provider({ region: 'eu' })).toMatch(/PostHog/);
  expect(provider({ region: 'eu', apiHost: '/ingest' })).toMatch(/PostHog/);
  expect(provider({ apiHost: 'https://ph.example.com' })).toBe(
    'duxt.posthog.provider.self'
  );
});

it('deletes this project’s keys and no other project’s', () => {
  const options = { key: 'phc_1', config: { persistence_name: 'docs' } };
  for (const key of [
    'ph_phc_1_posthog',
    'ph_phc_1_window_id',
    'ph_docs',
    '__ph_opt_in_out_phc_1'
  ])
    expect(isDuxtPostHogKey(key, options), key).toBe(true);
  for (const key of ['ph_phc_2_posthog', 'duxt:consent', 'graph_phc_1'])
    expect(isDuxtPostHogKey(key, options), key).toBe(false);
  expect(cookieDomains('docs.example.com')).toEqual([
    undefined,
    'docs.example.com',
    'example.com'
  ]);
});

it('warns where nothing can grant the consent', () => {
  expect(consentWarning('consent', false)).toMatch(/duxt-consent/);
  expect(consentWarning('consent', true)).toBeUndefined();
  expect(consentWarning('cookieless', false)).toBeUndefined();
});
