import { expect, it, vi } from 'vitest';
import {
  duxtConsentAsked,
  duxtConsentChoices,
  duxtConsentDuration,
  duxtConsentPurposes,
  duxtConsentRecords,
  duxtConsentSelection,
  duxtConsentStorage
} from '../app/utils/consent';
import { duxtConsentVideos } from '../app/utils/consent-videos';

vi.mock('@kirchdev/duxt/integration', () => ({ readDuxtBuildConfig: vi.fn() }));
const { privacyPolicyWarning } = await import('../module');

const DAY_SECONDS = 86_400;
const DAY = DAY_SECONDS * 1000;
const now = 1_000 * DAY;
const posthog: DuxtConsentService = {
  id: 'posthog',
  name: 'PostHog',
  purpose: 'analytics',
  provider: 'PostHog Inc.',
  description: 'Counts.',
  cookies: []
};
const services = [posthog, ...duxtConsentVideos];
const ids = (list: DuxtConsentService[]) => list.map(({ id }) => id);

it('asks again after the renewal, for a yes and a no alike', () => {
  const stored = {
    yes: { allowed: true, at: now - 365 * DAY },
    no: { allowed: false, at: now - 365 * DAY },
    young: { allowed: true, at: now - 364 * DAY }
  };
  expect(Object.keys(duxtConsentRecords(stored, { now, gpc: false }))).toEqual([
    'young'
  ]);
  expect(
    duxtConsentRecords(stored, { now, gpc: false, renewAfterDays: 30 })
  ).toEqual({});
});

it('takes anything it cannot read for no answer', () => {
  for (const stored of [undefined, null, 'yes', [1], { posthog: true }])
    expect(duxtConsentRecords(stored, { now, gpc: false })).toEqual({});
  expect(
    duxtConsentRecords(
      {
        a: { allowed: 'true', at: now },
        b: { allowed: true },
        c: { allowed: true, at: now + DAY }
      },
      { now, gpc: false }
    )
  ).toEqual({});
});

it('lets Global Privacy Control overrule an earlier yes, not a later one', () => {
  const stored = {
    earlier: { allowed: true, at: now },
    later: { allowed: true, at: now, gpc: true },
    no: { allowed: false, at: now }
  };
  expect(Object.keys(duxtConsentRecords(stored, { now, gpc: true }))).toEqual([
    'later',
    'no'
  ]);
  expect(duxtConsentChoices([posthog], {}, true)).toEqual({ posthog: false });
  expect(duxtConsentChoices([posthog], {}, false)).toEqual({
    posthog: undefined
  });
});

it('never opens the banner for videos alone', () => {
  expect(duxtConsentAsked(duxtConsentVideos, {})).toEqual([]);
  expect(ids(duxtConsentAsked(services, {}))).toEqual([
    'posthog',
    'youtube',
    'vimeo'
  ]);
});

it('asks only about what has no answer yet', () => {
  const answered = { allowed: false, at: now };
  expect(
    ids(duxtConsentAsked(services, { youtube: answered, vimeo: answered }))
  ).toEqual(['posthog']);
  expect(duxtConsentAsked(services, { posthog: answered })).toEqual([]);
});

it('says a lifetime in the reader’s language', () => {
  expect(duxtConsentDuration(365 * DAY_SECONDS, 'en-GB')).toBe('1 year');
  expect(duxtConsentDuration(30 * 60, 'de-DE')).toBe('30 Minuten');
  expect(duxtConsentDuration(7200, 'fr-FR')).toMatch(/^2\sheures$/);
  expect(duxtConsentDuration(45, 'en-GB')).toBe('45 seconds');
});

it('lists each purpose once and only from services still being asked about', () => {
  expect(duxtConsentPurposes(duxtConsentAsked(services, {}))).toEqual([
    'analytics',
    'media'
  ]);
  const no = { allowed: false, at: now };
  expect(
    duxtConsentPurposes(duxtConsentAsked(services, { youtube: no, vimeo: no }))
  ).toEqual(['analytics']);
});

it('opens each switch off until that service has been allowed', () => {
  expect(duxtConsentSelection(services, () => undefined)).toEqual({
    posthog: false,
    youtube: false,
    vimeo: false
  });
  const choices = duxtConsentChoices(
    services,
    {
      posthog: { allowed: false, at: now },
      youtube: { allowed: true, at: now }
    },
    false
  );
  expect(duxtConsentSelection(services, (id) => choices[id])).toEqual({
    posthog: false,
    youtube: true,
    vimeo: false
  });
});

it('summarises storage by type and longest declared lifetime', () => {
  const cookies: DuxtConsentCookie[] = [
    { name: 'visitor', type: 'cookie', lifetime: 30 * DAY_SECONDS },
    { name: 'visitor', type: 'storage', lifetime: 'unlimited' },
    { name: 'session', type: 'storage', lifetime: 'session' },
    { name: 'preferences', type: 'cookie', lifetime: 365 * DAY_SECONDS },
    { name: 'session', type: 'cookie', lifetime: 'session' }
  ];
  expect(duxtConsentStorage(cookies)).toEqual([
    { type: 'cookie', lifetime: 365 * DAY_SECONDS },
    { type: 'storage', lifetime: 'unlimited' }
  ]);
  expect(duxtConsentStorage(duxtConsentVideos[0]!.cookies)).toEqual([
    { type: 'storage', lifetime: 'unlimited' }
  ]);
  expect(duxtConsentStorage([cookies[2]!])).toEqual([
    { type: 'storage', lifetime: 'session' }
  ]);
  expect(duxtConsentStorage([])).toEqual([]);
});

it('warns while no config names a privacy policy', () => {
  expect(privacyPolicyWarning(undefined, { legal: {} })).toMatch(
    /privacyPolicy/
  );
  expect(
    privacyPolicyWarning(undefined, { legal: { privacyPolicy: '/privacy' } })
  ).toBeUndefined();
});
