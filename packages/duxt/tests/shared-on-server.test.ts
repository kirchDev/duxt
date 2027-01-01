import {
  computed,
  createSSRApp,
  defineComponent,
  getCurrentInstance,
  h,
  inject,
  onServerPrefetch,
  provide,
  reactive,
  ref,
  shallowReactive,
  toRaw,
  type App,
  type VNode
} from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useDuxtCollection } from '../app/composables/useDuxtCollection';
import { useDuxtConfig } from '../app/composables/useDuxtConfig';
import { useDuxtNavigation } from '../app/composables/useDuxtNavigation';
import {
  useDuxtLink,
  useDuxtPath,
  useDuxtRouterPath
} from '../app/composables/useDuxtPath';
import { useDuxtVersion } from '../app/composables/useDuxtVersion';
import * as decisionLog from '../app/utils/decision-log';
import { duxtDefaults, mergeDuxtConfig } from '../app/utils/duxt-config';
import * as localePath from '../app/utils/locale-path';
import * as navigationTree from '../app/utils/navigation-tree';
import * as versionChoices from '../app/utils/version-choices';
import * as versionPaths from '../app/utils/version-paths';

vi.mock('#build/duxt-section-targets.mjs', () => ({ default: {} }));

/**
 * The layer's own composables in a real server render, with only Nuxt replaced.
 *
 * Two versions in two languages, so a state of the wrong request shows in every
 * value a component prints.
 */
const LOCALES = ['en-GB', 'ar'];
const PAGES = ['docs_en-GB /guide'];
const PAGE_ROUTE = Symbol('page route');

const reads = vi.fn<(question: string) => void>();
let offline: boolean;

function createNuxtApp(path: string, title: string) {
  const [, first = ''] = path.split('/');
  return {
    payload: shallowReactive<Record<string, unknown>>({}),
    state: new Map<string, unknown>(),
    route: { path, meta: {} },
    appConfig: {
      duxt: {
        title: { 'en-GB': title, ar: `${title} (ar)` },
        resolvedSources: ['', '/v1'].flatMap((prefix) =>
          LOCALES.map((locale) => ({
            collection: `docs${prefix}_${locale}`,
            prefix,
            repo: 'demo',
            locale,
            isDefaultLocale: locale === 'en-GB',
            isDefault: !prefix,
            version: prefix ? 'v1' : 'v2'
          }))
        )
      }
    },
    $i18n: {
      locale: ref(LOCALES.includes(first) ? first : 'en-GB'),
      locales: ref(LOCALES.map((code) => ({ code }))),
      fallbackLocale: ref('en-GB'),
      te: () => false,
      t: (key: string) => key
    }
  };
}

const nuxtApps = new WeakMap<App, ReturnType<typeof createNuxtApp>>();
const useNuxtApp = () => nuxtApps.get(getCurrentInstance()!.appContext.app)!;

/**
 * What Nuxt's does in a server render: every call runs the handler, a failure
 * leaves the default, and only the calling component is held back.
 */
function useAsyncData<T>(
  key: () => string,
  handler: () => Promise<T>,
  options: { default?: () => T } = {}
) {
  const { payload } = useNuxtApp();
  const name = key();
  const loading = handler().then(
    (answer) => void (payload[name] = answer),
    () => {}
  );
  onServerPrefetch(() => loading);
  const data = computed(() => payload[key()] ?? options.default?.() ?? null);
  return Object.assign(
    loading.then(() => ({ data })),
    { data }
  );
}

/** A database that takes a moment, so renders overlap. */
async function ask<T>(question: string, answer: T) {
  reads(question);
  await new Promise((done) => setTimeout(done, 1));
  if (offline) throw new Error('database offline');
  return answer;
}

beforeEach(() => {
  offline = false;
  vi.stubEnv('SERVER', '1');
  const globals = {
    ...decisionLog,
    ...localePath,
    ...navigationTree,
    ...versionChoices,
    ...versionPaths,
    computed,
    duxtDefaults,
    mergeDuxtConfig,
    onServerPrefetch,
    toRaw,
    useDuxtCollection,
    useDuxtConfig,
    useDuxtPath,
    useDuxtRouterPath,
    useNuxtApp,
    useAsyncData,
    useAppConfig: () => useNuxtApp().appConfig,
    useI18n: () => useNuxtApp().$i18n,
    useRoute: () => inject(PAGE_ROUTE, useNuxtApp().route),
    useRouter: () => ({ currentRoute: { value: useNuxtApp().route } }),
    useLocalePath: () => {
      const { locale } = useNuxtApp().$i18n;
      return (path: string) =>
        locale.value === 'en-GB' ? path : `/${locale.value}${path}`;
    },
    useState: (key: string, init: () => unknown) => {
      const { state } = useNuxtApp();
      if (!state.has(key)) state.set(key, ref(init()));
      return state.get(key);
    },
    publishesPage: (collection: string, path: string) =>
      ask(`${collection} ${path}`, PAGES.includes(`${collection} ${path}`)),
    queryCollectionNavigation: (collection: string) =>
      ask(`tree of ${collection}`, [
        { title: `Tree of ${collection}`, path: '/guide' }
      ]),
    queryCollection: () => {
      const query = { where: () => query, select: () => query, all: () => [] };
      return query;
    }
  };
  for (const [name, value] of Object.entries(globals))
    vi.stubGlobal(name, value);
});
afterEach(() => {
  reads.mockClear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function render(path: string, title: string, children: () => VNode[]) {
  const app = createSSRApp(children);
  nuxtApps.set(app, createNuxtApp(path, title));
  return renderToString(app);
}

/** Nuxt hands a page a route object of its own. */
const Page = defineComponent({
  setup(_, { slots }) {
    provide(PAGE_ROUTE, reactive({ ...useNuxtApp().route }));
    return () => slots.default?.();
  }
});

/**
 * Prints what it reads. With a pause the other request goes on in between,
 * without one nothing but the data it reads holds it back.
 */
const Reader = defineComponent({
  props: { pause: { type: Number, default: 0 } },
  setup({ pause }, { slots }) {
    const duxt = useDuxtConfig();
    const path = useDuxtPath();
    const link = useDuxtLink();
    const { collection } = useDuxtCollection();
    const { current, preferredPath } = useDuxtVersion();
    const { data: navigation } = useDuxtNavigation();
    const print = () => [
      h(
        'p',
        [
          duxt.title,
          path.value,
          link('/guide'),
          collection.value,
          current.value?.version,
          preferredPath.value,
          navigation.value?.map((item) => item.title)
        ].join(' | ')
      ),
      slots.default?.()
    ];
    return pause
      ? new Promise<typeof print>((done) => setTimeout(done, pause, print))
      : print;
  }
});
const site = () => [
  h(Reader, () => h(Reader, { pause: 3 })),
  h(Page, () => [h(Reader, { pause: 2 }), h(Reader)]),
  h(Reader, { pause: 1 })
];
const printed = (html: string) =>
  [...html.matchAll(/<p>(.*?)<\/p>/g)].map(([, text]) => text);

it('keeps two requests that render at once apart', async () => {
  const [english, arabic] = await Promise.all([
    render('/v1/gone', 'First', site),
    render('/ar/guide', 'Second', site)
  ]);

  expect(printed(english)).toEqual(
    Array(5).fill(
      'First | /v1/gone | /guide | docs/v1_en-GB | v1 | / | Tree of docs/v1_en-GB'
    )
  );
  expect(printed(arabic)).toEqual(
    Array(5).fill(
      'Second (ar) | /guide | /ar/guide | docs_ar | v2 | /guide | Tree of docs_en-GB'
    )
  );
});

it.each([
  ['version', () => useDuxtVersion().preferredPath, '/'],
  [
    'navigation',
    () => {
      const { data } = useDuxtNavigation();
      return computed(() => data.value?.[0]?.title);
    },
    'Tree of docs/v1_en-GB'
  ]
])('holds back every component that shares the %s', async (_, read, text) => {
  const Component = defineComponent({
    setup() {
      const value = read();
      return () => h('p', value.value);
    }
  });
  const html = await render('/v1/gone', 'Site', () => [
    h(Component),
    h(Component)
  ]);

  expect(printed(html)).toEqual([text, text]);
});

it('asks the database once for all components that follow one route', async () => {
  await render('/v1/guide', 'Site', site);

  // The layout follows one route object and the page another.
  expect(reads.mock.calls.flat().toSorted()).toEqual([
    'docs_en-GB /guide',
    'docs_en-GB /guide',
    'tree of docs/v1_en-GB'
  ]);
});

it('renders every component when the database fails', async () => {
  offline = true;

  expect(printed(await render('/v1/guide', 'Site', site))).toEqual(
    Array(5).fill('Site | /v1/guide | /guide | docs/v1_en-GB | v1 | /guide | ')
  );
});

/** What two components of the layout and one of the page are handed. */
async function statesOf(path: string) {
  const states: unknown[][] = [];
  const Component = defineComponent({
    setup() {
      states.push([
        useDuxtPath(),
        useDuxtConfig(),
        useDuxtLink(),
        useDuxtCollection(),
        useDuxtVersion(),
        useDuxtNavigation()
      ]);
      return () => null;
    }
  });
  await render(path, 'Site', () => [
    h(Component),
    h(Component),
    h(Page, () => h(Component))
  ]);
  return states;
}

it('makes one state for the components that follow one route', async () => {
  const [first, second, page] = await statesOf('/guide');

  for (const [index, state] of first!.entries()) {
    expect(second![index]).toBe(state);
    expect(page![index]).not.toBe(state);
  }
});

it('leaves every component its own state in the browser', async () => {
  vi.stubEnv('SERVER', '');
  const [first, second] = await statesOf('/guide');

  for (const [index, state] of first!.entries()) {
    expect(second![index]).not.toBe(state);
  }
});
