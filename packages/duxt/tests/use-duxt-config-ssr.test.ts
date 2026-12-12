import { computed, createSSRApp, h, ref, toRaw } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { duxtDefaults, mergeDuxtConfig } from '../app/utils/duxt-config';

/**
 * A server render merges app.config ONCE per Nuxt app.
 *
 * Vue evaluates a computed again during SSR after any reactive write
 * anywhere, and `useDuxtConfig` used to build a new merged object on every
 * evaluation, so its per-app cache met a new config each time and resolved all
 * of it again. These renders are real SSR renders, so the computeds below are
 * Vue's SSR computeds, re-evaluated as they are on a server.
 */

const written = (label: string) => ({
  title: 'Site',
  sections: [{ label, to: '/docs' }],
  footer: { copyright: 'Footer' },
  resolvedSources: []
});

/** One server render, with its own Nuxt app and app.config, as Nuxt makes them. */
async function render(label: string, reads: number) {
  const nuxtApp = {
    $i18n: {
      locale: { value: 'en-US' },
      messages: { value: { 'en-US': {} } },
      te: () => false,
      t: (key: string) => key
    }
  };
  const appConfig = { duxt: written(label) };
  vi.stubGlobal('useNuxtApp', () => nuxtApp);
  vi.stubGlobal('useAppConfig', () => appConfig);

  const { useDuxtConfig } = await import('../app/composables/useDuxtConfig');
  const seen: string[] = [];
  const app = createSSRApp({
    setup() {
      const config = useDuxtConfig();
      const unrelated = ref(0);
      for (let read = 0; read < reads; read++) {
        seen.push(String(config.sections?.[0]?.label));
        // Any reactive write makes Vue evaluate SSR computeds again.
        unrelated.value++;
      }
      return () => h('p', seen.join(','));
    }
  });
  await renderToString(app);
  return seen;
}

describe('useDuxtConfig in a server render', () => {
  const merge = vi.fn(mergeDuxtConfig);

  beforeEach(() => {
    vi.resetModules();
    merge.mockClear();
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('toRaw', toRaw);
    vi.stubGlobal('mergeDuxtConfig', merge);
    vi.stubGlobal('duxtDefaults', duxtDefaults);
    vi.stubGlobal('useDuxtPath', () => computed(() => '/docs'));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('merges app.config once, however often the render reads it', async () => {
    expect(await render('Docs', 5)).toEqual(Array(5).fill('Docs'));
    expect(merge).toHaveBeenCalledTimes(1);
  });

  it('merges again for the next render, which reads its own app.config', async () => {
    await render('Docs', 2);
    expect(await render('Handbook', 2)).toEqual(['Handbook', 'Handbook']);
    expect(merge).toHaveBeenCalledTimes(2);
  });
});
