import { createRequire } from 'node:module';
import type { NuxtApp } from 'nuxt/app';
import { afterEach, expect, it, vi } from 'vitest';
import { useDuxtConsent } from '../../../packages/duxt/app/composables/useDuxtConsent';

const require = createRequire(import.meta.url);
const { computed, shallowRef } = createRequire(
  require.resolve('nuxt/package.json')
)('vue');

afterEach(() => vi.unstubAllGlobals());

it.each([
  { key: 'phc_test_dummy', query: '', connected: true },
  { key: undefined, query: '', connected: false },
  { key: undefined, query: '', configuredOnServer: true, connected: true },
  { key: undefined, query: '?fixture-consent', connected: true },
  { key: undefined, query: '?fixture-posthog=consent', connected: true },
  {
    key: 'phc_test_dummy',
    query: '?fixture-posthog=cookieless',
    connected: false
  }
])(
  'keeps the consent tool connected=$connected with key=$key, query=$query and server=$configuredOnServer',
  async ({ key, query, connected, configuredOnServer }) => {
    const app = {} as NuxtApp;
    vi.stubGlobal('defineNuxtPlugin', (plugin: unknown) => plugin);
    vi.stubGlobal('useNuxtApp', () => app);
    vi.stubGlobal('useDuxtConsent', useDuxtConsent);
    vi.stubGlobal('useRequestURL', () => new URL(`https://duxt.app/${query}`));
    vi.stubGlobal('useAppConfig', () => ({ duxt: { posthog: { key } } }));
    vi.stubGlobal('useState', (_key: string, initial: () => boolean) => ({
      value: configuredOnServer ?? initial()
    }));
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('shallowRef', shallowRef);

    // The consent plugin connects before the fixture runs.
    const open = vi.fn();
    useDuxtConsent().connect({ open, allow: vi.fn() });
    const { default: fixture } =
      await import('../fixtures/build-extension/app/plugins/consent');
    await fixture.setup!(app);

    const footerConsent = useDuxtConsent();
    expect(footerConsent.connected.value).toBe(connected);
    footerConsent.open();
    expect(open).toHaveBeenCalledTimes(connected ? 1 : 0);
  }
);
