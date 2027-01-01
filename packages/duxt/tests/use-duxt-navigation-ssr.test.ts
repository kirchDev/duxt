import { computed, createSSRApp, h, ref, toRaw, type Ref } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('#build/duxt-section-targets.mjs', () => ({ default: {} }));

const decisionLog = { path: '/adr' };
const collection = ref('docs');
let state: Ref<Record<string, unknown>>;
let readKey: () => string;

beforeEach(() => {
  collection.value = 'docs';
  const stubs = {
    computed,
    toRaw,
    useDuxtPath: () => ref('/'),
    useDuxtConfig: () => ({ decisionLog }),
    useDuxtCollection: () => ({
      collection,
      baseCollection: collection,
      source: ref({ collection: 'docs', prefix: '/v1' }),
      fallbacks: ref([])
    }),
    useI18n: () => ({ locale: ref('en-US') }),
    useLocalePath: () => (path: string) => path,
    useState: (_key: string, init: () => Record<string, unknown>) =>
      (state = ref(init())),
    useAsyncData: (key: () => string) => {
      readKey = key;
    }
  };
  for (const [name, stub] of Object.entries(stubs)) vi.stubGlobal(name, stub);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** Runs the test where Vue evaluates computeds as it does in a server render. */
async function render(test: () => void) {
  const { useDuxtNavigation } =
    await import('../app/composables/useDuxtNavigation');
  await renderToString(
    createSSRApp({
      setup() {
        useDuxtNavigation();
        test();
        return () => h('p');
      }
    })
  );
}

it('keeps what a page has computed when its key is read again', () =>
  render(() => {
    const evaluate = vi.fn(() => 'title');
    const title = computed(evaluate);
    readKey();
    expect(title.value).toBe('title');

    readKey();
    expect(title.value).toBe('title');
    expect(evaluate).toHaveBeenCalledOnce();
  }));

it('hands the next collection to the handler together with its key', () =>
  render(() => {
    expect(readKey()).toContain('duxt-navigation-docs-');
    expect(state.value).toMatchObject({
      base: 'docs',
      prefix: '/v1',
      decisionLog
    });

    collection.value = 'guides';
    expect(readKey()).toContain('duxt-navigation-guides-');
    expect(state.value.base).toBe('guides');
  }));
