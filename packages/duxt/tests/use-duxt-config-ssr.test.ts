import { computed, createSSRApp, h, reactive, ref, toRaw } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { duxtDefaults, mergeDuxtConfig } from '../app/utils/duxt-config';

const generated = {
  type: 'changelog',
  slug: 'changelog',
  declaration: 0,
  navigation: 'sections',
  label: { 'en-US': 'Changelog', 'de-DE': 'Änderungen' }
};

const written = (label: string) => ({
  title: 'Site',
  sections: [{ label, to: '/docs' }],
  footer: { copyright: 'Footer' },
  resolvedSources: [
    { prefix: '', isDefault: true },
    { prefix: '/v1', version: 'v1' },
    { prefix: '/changelog', generated },
    { prefix: '/v1/changelog', version: 'v1', generated }
  ]
});

async function setupApp(config = written('Docs'), browser = false) {
  const locale = ref('en-US');
  const nuxtApp = {
    $i18n: { locale, te: () => false, t: (key: string) => key }
  };
  const raw = { duxt: config };
  // Nuxt gives each request a plain app.config and the browser a reactive one.
  const appConfig = browser ? reactive(raw) : raw;
  let path = ref('/docs');
  vi.stubGlobal('useNuxtApp', () => nuxtApp);
  vi.stubGlobal('useAppConfig', () => appConfig);
  vi.stubGlobal('useDuxtPath', () => path);

  const { useDuxtConfig } = await import('../app/composables/useDuxtConfig');
  return {
    appConfig,
    locale,
    reader(position = ref('/docs')) {
      path = position;
      return useDuxtConfig();
    }
  };
}

/** Exercise Vue's SSR computeds, including their refresh after reactive writes. */
async function render(read: () => void) {
  await renderToString(
    createSSRApp({
      setup() {
        read();
        return () => h('p');
      }
    })
  );
}

const merge = vi.fn(mergeDuxtConfig);

beforeEach(() => {
  vi.resetModules();
  merge.mockClear();
  vi.stubEnv('DEV', false);
  vi.stubGlobal('computed', computed);
  vi.stubGlobal('toRaw', toRaw);
  vi.stubGlobal('mergeDuxtConfig', merge);
  vi.stubGlobal('duxtDefaults', duxtDefaults);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('useDuxtConfig in a server render', () => {
  it.each([false, true])(
    'shares one merge across SSR readers (dev: %s)',
    async (dev) => {
      vi.stubEnv('DEV', dev);
      const { reader } = await setupApp();
      await render(() => {
        const path = ref('/docs');
        const first = reader();
        const second = reader(path);
        expect(first.sections).toBe(second.sections);

        const unrelated = ref(0);
        unrelated.value++;
        path.value = '/v1/docs';
        expect(second.sections?.[1]?.to).toBe('/v1/changelog');
        expect(first.sections?.[1]?.to).toBe('/changelog');
        expect(first.footer).toBe(second.footer);
      });
      expect(merge).toHaveBeenCalledTimes(1);
    }
  );

  it('prevents one reader from changing another reader’s section', async () => {
    const config = written('Docs');
    const { reader } = await setupApp({
      ...config,
      resolvedSources: config.resolvedSources.slice(0, 2)
    });
    await render(() => {
      const current = reader();
      const versioned = reader(ref('/v1/docs'));
      const section = current.sections![0]!;
      expect(versioned.sections).toBe(current.sections);
      const changed = Reflect.set(section, 'label', 'Changed');

      expect(versioned.sections?.[0]?.label).toBe('Docs');
      expect(changed).toBe(false);
      expect(
        Reflect.set(current.resolvedSources![0]!, 'prefix', '/other')
      ).toBe(false);
      expect(Reflect.set(current.sections!, 0, { label: 'Changed' })).toBe(
        false
      );
      expect(Reflect.defineProperty(current, 'sections', { value: [] })).toBe(
        false
      );
    });
  });

  it('resolves a new locale from the same snapshot', async () => {
    const { appConfig, locale, reader } = await setupApp();
    await render(() => {
      const first = reader();
      const second = reader(ref('/v1/docs'));
      expect(first.title).toBe('Site');
      expect(first.sections?.map(({ label }) => label)).toEqual([
        'Docs',
        'Changelog'
      ]);

      appConfig.duxt.title = 'Renamed';
      appConfig.duxt.sections[0]!.label = 'Changed';
      locale.value = 'de-DE';

      expect(second.title).toBe('Site');
      expect(second.sections?.map(({ label }) => label)).toEqual([
        'Docs',
        'Änderungen'
      ]);
    });
    expect(merge).toHaveBeenCalledTimes(1);
  });

  it('merges again for the next render, which reads its own app.config', async () => {
    for (const label of ['Docs', 'Handbook']) {
      const { reader } = await setupApp(written(label));
      await render(() => {
        expect(reader().sections?.[0]?.label).toBe(label);
      });
    }
    expect(merge).toHaveBeenCalledTimes(2);
  });
});

it('refreshes shared browser readers after an in-place app.config edit in dev', async () => {
  vi.stubEnv('DEV', true);
  const { appConfig, reader } = await setupApp(written('Docs'), true);
  const first = reader();
  const second = reader(ref('/v1/docs'));
  const before = first.sections;
  expect(before?.[0]?.label).toBe('Docs');
  expect(second.sections?.[0]?.label).toBe('Docs');

  appConfig.duxt.sections[0]!.label = 'Handbook';

  expect(first.sections?.[0]?.label).toBe('Handbook');
  expect(second.sections?.[0]?.label).toBe('Handbook');
  expect(before?.[0]?.label).toBe('Docs');
  expect(merge).toHaveBeenCalledTimes(2);
});
