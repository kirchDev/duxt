import { computed, toRaw } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDuxtConfigCache } from '../app/utils/duxt-config-cache';
import { duxtDefaults, mergeDuxtConfig } from '../app/utils/duxt-config';
import {
  isMachineRoute,
  localeCodesOf,
  stripLocalePrefix
} from '../app/utils/locale-path';
import {
  createDuxtConfigShare,
  createDuxtLinkShare,
  duxtFingerprint
} from '../app/utils/prerender/share';
import { isInside } from '../app/utils/version-paths';

/**
 * What the prerender shares between pages must never let one page — or one
 * host, tenant or locale — answer for another, and a live server must share
 * nothing at all. One case per way it could (review of #348).
 */

const shares = vi.hoisted(() => ({ value: true }));
vi.mock('../app/utils/prerender/share', async (original) => ({
  ...(await original<typeof import('../app/utils/prerender/share')>()),
  prerenderShares: () => shares.value
}));

const written = () => ({
  title: 'Site',
  sections: [{ label: 'Docs', to: '/docs' }],
  footer: { copyright: 'brand' },
  resolvedSources: []
});

const lookupOf = (messages: Record<string, unknown>) => (key: string) => {
  const message = messages[key];
  return typeof message === 'function'
    ? (message as () => string)()
    : (message as string | undefined);
};

describe('the merged config the prerender shares', () => {
  // Finding 1: `mergeDuxtConfig` takes lists by reference.
  it('is not changed by a page that edits its own app.config after reading it', () => {
    const share = createDuxtConfigShare();
    const first = written();
    share.merged(first);
    first.sections[0]!.label = 'Private A';

    expect(share.merged(written()).sections?.[0]?.label).toBe('Docs');
  });

  // Finding 4: JSON drops functions, so two configs differing only in one
  // compared equal.
  it('tells configs apart that differ only in a function', () => {
    const share = createDuxtConfigShare();
    const sample = (generate: () => string) => ({
      ...written(),
      requestSamples: [{ id: 'curl', label: 'cURL', generate }]
    });
    const forA = () => 'https://a.example';
    const forB = () => 'https://b.example';
    share.merged(sample(forA));

    const merged = share.merged(sample(forB)) as unknown as {
      requestSamples: { generate: () => string }[];
    };
    expect(merged.requestSamples[0]!.generate).toBe(forB);
  });
});

describe('the resolved config the prerender shares', () => {
  // Finding 2: the answer is handed to every later page.
  it('cannot be written into by the page it was handed to', () => {
    const share = createDuxtConfigShare();
    const lookup = lookupOf({ brand: 'Brand' });
    const first = share.cache.resolve(
      share.merged(written()),
      '/docs',
      'en-GB',
      lookup
    );

    expect(() => {
      (first.sections as { label: string }[])[0]!.label = 'Changed';
    }).toThrow(TypeError);
    expect(
      share.cache.resolve(share.merged(written()), '/docs', 'en-GB', lookup)
        .sections?.[0]?.label
    ).toBe('Docs');
  });
});

describe('a cache outside the prerender', () => {
  // Finding 7: `updateAppConfig` edits app.config in place, so an answer
  // remembered by identity keeps the old text.
  it('answers a new position with what app.config says now', () => {
    const cache = createDuxtConfigCache();
    const config = mergeDuxtConfig(written(), duxtDefaults);
    const lookup = lookupOf({});
    cache.resolve(config, '/docs', 'en-GB', lookup);
    (config.sections as { label: string }[])[0]!.label = 'Renamed';

    expect(
      cache.resolve(config, '/elsewhere', 'en-GB', lookup).sections?.[0]?.label
    ).toBe('Renamed');
  });
});

describe('duxtFingerprint', () => {
  it('names a function by its identity rather than dropping it', () => {
    expect(duxtFingerprint({ brand: () => 'A' })).not.toBe(
      duxtFingerprint({ brand: () => 'B' })
    );
    const same = () => 'A';
    expect(duxtFingerprint({ brand: same })).toBe(
      duxtFingerprint({ brand: same })
    );
  });
});

describe('createDuxtLinkShare', () => {
  it('asks again for another host, locale or path, and only then', () => {
    const links = createDuxtLinkShare();
    const resolve = vi.fn(() => '/x');

    links('a', 'de-DE', '/guide', resolve);
    links('a', 'de-DE', '/guide', resolve);
    expect(resolve).toHaveBeenCalledTimes(1);
    links('b', 'de-DE', '/guide', resolve);
    links('a', 'en-US', '/guide', resolve);
    links('a', 'de-DE', '/other', resolve);
    expect(resolve).toHaveBeenCalledTimes(4);
  });
});

/** One server render: a Nuxt app of its own, as Nuxt makes one per request. */
interface Request {
  host?: string;
  locale?: string;
  /** The locale `useI18n()` reports, when a component has its own. */
  componentLocale?: string;
  messages?: Record<string, unknown>;
  /** What `localePath` answers on this request. */
  localePath?: (path: string) => string;
}

function serve(request: Request) {
  const locale = request.locale ?? 'en-US';
  const messages = request.messages ?? { brand: 'Brand' };
  const asked: string[] = [];
  const $i18n = {
    locale: { value: locale },
    messages: { value: { [locale]: messages } },
    te: (key: string) => (asked.push(key), key in messages),
    t: (key: string) => lookupOf(messages)(key) ?? key
  };
  const nuxtApp = { $i18n };
  const localePath = vi.fn(request.localePath ?? ((path: string) => path));

  vi.stubGlobal('useNuxtApp', () => nuxtApp);
  vi.stubGlobal('useAppConfig', () => ({ duxt: written() }));
  vi.stubGlobal('useDuxtPath', () => computed(() => '/docs'));
  vi.stubGlobal(
    'useRequestURL',
    () => new URL(`https://${request.host ?? 'a.example'}/docs`)
  );
  vi.stubGlobal('useLocalePath', () => localePath);
  vi.stubGlobal('useI18n', () => ({
    locale: { value: request.componentLocale ?? locale },
    locales: computed(() => [{ code: 'en-US' }, { code: 'de-DE' }])
  }));
  vi.stubGlobal('useRouter', () => ({ resolve: () => ({ name: 'page' }) }));
  vi.stubGlobal('useRoute', () => ({ meta: {}, path: '/docs' }));

  return { asked, localePath };
}

describe('the composables', () => {
  beforeEach(() => {
    vi.resetModules();
    for (const [name, value] of Object.entries({
      computed,
      toRaw,
      mergeDuxtConfig,
      duxtDefaults,
      isInside,
      isMachineRoute,
      localeCodesOf,
      stripLocalePrefix
    }))
      vi.stubGlobal(name, value);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    shares.value = true;
  });

  const config = async () =>
    (await import('../app/composables/useDuxtConfig')).useDuxtConfig;
  const link = async () =>
    (await import('../app/composables/useDuxtPath')).useDuxtLink;

  // Finding 3: two tenants' catalogues serialised to the same JSON.
  it('give each tenant its own translation in the prerender', async () => {
    const useDuxtConfig = await config();
    serve({ messages: { brand: () => 'A' } });
    expect(useDuxtConfig().footer?.copyright).toBe('A');

    serve({ messages: { brand: () => 'B' } });
    expect(useDuxtConfig().footer?.copyright).toBe('B');
  });

  // Finding 5: nuxt-i18n fits the routes to the host.
  it('localise a link again on another host in the prerender', async () => {
    const useDuxtLink = await link();
    serve({ host: 'a.example', locale: 'de-DE', localePath: (path) => path });
    expect(useDuxtLink()('/guide')).toBe('/guide');

    serve({
      host: 'b.example',
      locale: 'de-DE',
      localePath: (path) => `/de-DE${path}`
    });
    expect(useDuxtLink()('/guide')).toBe('/de-DE/guide');
  });

  // Finding 6: `localePath` follows the routing locale, not a component's.
  it('remember a link under the routing locale, not a component locale', async () => {
    const useDuxtLink = await link();
    serve({ locale: 'en-US', componentLocale: 'de-DE' });
    expect(useDuxtLink()('/guide')).toBe('/guide');

    serve({ locale: 'de-DE', localePath: (path) => `/de-DE${path}` });
    expect(useDuxtLink()('/guide')).toBe('/de-DE/guide');
  });

  // Finding 8: with `stripMessagesPayload`, nuxt-i18n ships only the keys a
  // request looked up, and a live server strips; a cached answer looks
  // nothing up.
  it('share nothing between requests outside the prerender', async () => {
    shares.value = false;
    const useDuxtConfig = await config();
    const useDuxtLink = await link();

    for (const _ of [1, 2]) {
      const { asked, localePath } = serve({});
      expect(useDuxtConfig().footer?.copyright).toBe('Brand');
      expect(asked).toContain('brand');
      useDuxtLink()('/guide');
      expect(localePath).toHaveBeenCalledWith('/guide');
    }
  });
});
