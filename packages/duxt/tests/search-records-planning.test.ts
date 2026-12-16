import { expect, it, vi } from 'vitest';
import type { Nuxt } from '@nuxt/schema';
import type { DuxtPrerenderCommand } from '../build/cli/cli';
import { setupSplitPrerender } from '../build/prerender/build';
import { duxtManifest } from '../build/sections/sections-resolve';
import searchRecords from '../modules/search-records';

vi.mock('../build/content/content-cache', () => ({
  snapshotParseCache: () => {},
  readContentCache: () => [
    {
      path: '/start',
      collection: 'docs',
      file: 'docs/1.start.md',
      content: { stem: '1.start', title: 'Start' }
    }
  ]
}));

/** A site with one page and one listener, built as a split build's command. */
async function built(command?: DuxtPrerenderCommand) {
  const hooks = new Map<string, (() => unknown)[]>();
  const nuxt = {
    options: {
      rootDir: '/fixture',
      _layers: [{ config: { rootDir: '/fixture', i18n: { locales: ['en'] } } }],
      build: { templates: [] },
      appConfig: {
        duxt: { resolvedSources: duxtManifest([{ path: 'docs' }]) }
      },
      serverHandlers: [],
      i18n: { defaultLocale: 'en', strategy: 'no_prefix', locales: ['en'] }
    },
    callHook: vi.fn(),
    hooks: { _hooks: { 'duxt:search:records': [() => {}] } },
    hook: (name: string, handler: () => unknown) =>
      hooks.set(name, [...(hooks.get(name) ?? []), handler])
  } as unknown as Nuxt;
  if (command)
    setupSplitPrerender(
      nuxt,
      command,
      undefined,
      '/fixture/result',
      '/fixture/staging',
      new Error('stopped')
    );
  searchRecords(undefined, nuxt);
  for (const handler of hooks.get('build:done') ?? []) await handler();
  return vi
    .mocked(nuxt.callHook)
    .mock.calls.filter(([name]) => name === 'duxt:search:records')
    .map(([, records]) => (records as { url: string }[]).map(({ url }) => url));
}

it('collects no search records in the build that only plans a split build', async () => {
  expect(
    await built({
      operation: 'inventory',
      plan: '/fixture/plan',
      parts: 'auto'
    })
  ).toEqual([]);
});

it.each<[string, DuxtPrerenderCommand | undefined]>([
  ['an ordinary build', undefined],
  [
    'the assembly of a split build',
    {
      operation: 'assemble',
      plan: '/fixture/plan',
      shards: '/fixture/shards',
      output: '/fixture/output'
    }
  ]
])(
  'hands the search records of %s to its listeners',
  async (_name, command) => {
    expect(await built(command)).toEqual([['/start']]);
  }
);
