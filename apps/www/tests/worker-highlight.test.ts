import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Nuxt } from 'nuxt/schema';
import { bundledLanguages } from 'shiki/langs';
import githubLight from 'shiki/themes/github-light.mjs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setupPrerenderHighlight } from '../../../packages/duxt/build/prerender/highlight';
import { beginSourceSnapshot } from '../../../packages/duxt/build/prerender/source-snapshot';

const state = vi.hoisted(() => ({ nuxt: undefined as unknown }));
vi.mock('nuxt/kit', () => ({
  addTemplate: () => {},
  useNuxt: () => state.nuxt
}));
// The test reads the config beside builds that own these files.
vi.mock('../scripts/nuxt-process-guard.ts', () => ({
  claimNuxtProcess: () => {}
}));
vi.mock('@kirchdev/duxt/og-image-cache', () => ({
  duxtOgImageBuildCache: () => ({ base: '' }),
  duxtOgImageFingerprint: () => '',
  duxtOgImageRendererVersions: () => ({})
}));

const rootDir = '/site';
const parsedRows = join(rootDir, '.data/content/contents.sqlite');

/** The site's own `modules:before` hook on a Workers build. */
async function workerBuild() {
  const hooks = new Map<string, ((...args: unknown[]) => unknown)[]>();
  const nuxt = {
    options: {
      rootDir,
      content: {
        _localDatabase: undefined as { filename?: string } | undefined,
        build: { markdown: { highlight: { langs: ['markdown', 'yaml'] } } }
      }
    },
    hook: (name: string, handler: (...args: unknown[]) => unknown) =>
      hooks.set(name, [...(hooks.get(name) ?? []), handler]),
    hooks: { beforeEach: () => {} }
  };
  state.nuxt = nuxt;
  const { default: config } = await import('../nuxt.config.ts');
  await (config.hooks!['modules:before'] as () => unknown)();
  const call = async (name: string, ...args: unknown[]) => {
    for (const handler of hooks.get(name) ?? []) await handler(...args);
  };
  return {
    nuxt: nuxt as unknown as Nuxt,
    rows: () => nuxt.options.content._localDatabase?.filename,
    configSources: async () => {
      const paths: string[] = [];
      await call('mdc:configSources', paths);
      return paths;
    },
    close: () => call('close')
  };
}

/** What the highlighter Content uses makes of the last of these blocks. */
async function highlight(
  configSources: string[],
  ...blocks: [lang: string, code: string][]
) {
  const mdc = createRequire(
    createRequire(import.meta.url).resolve('@nuxt/content')
  ).resolve('@nuxtjs/mdc');
  const { createShikiHighlighter } = await import(
    pathToFileURL(join(dirname(mdc), 'runtime/highlighter/shiki.js')).href
  );
  const configs = await Promise.all(
    configSources.map(async (path) => (await import(path)).default)
  );
  const highlighter = createShikiHighlighter({
    bundledLangs: bundledLanguages,
    bundledThemes: { 'github-light': githubLight },
    getMdcConfigs: async () => configs
  });
  let tree: unknown;
  for (const [lang, code] of blocks)
    ({ tree } = await highlighter(code, lang, { light: 'github-light' }));
  return tree;
}

const page: [string, string] = [
  'markdown',
  '---\ntitle: A page\norder: 1\n---\n\n# Text'
];
const yaml: [string, string] = ['yaml', 'title: Another page'];

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NITRO_PRESET', 'cloudflare-module');
  vi.stubEnv('DUXT_DEPLOY_BASELINE_PLAN', undefined);
  vi.stubEnv('DUXT_DEPLOY_DETERMINISM_DIR', undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
});

it('highlights frontmatter alike in a Workers build whichever page is parsed first', async () => {
  // Without the site's setup, the order decides.
  expect(await highlight([], page)).not.toEqual(
    await highlight([], yaml, page)
  );

  const build = await workerBuild();
  try {
    const sources = await build.configSources();
    expect(build.rows()).toBe(`${parsedRows}.prerender`);
    expect(await highlight(sources, page)).toEqual(
      await highlight(sources, yaml, page)
    );
  } finally {
    await build.close();
  }
});

it('leaves the setup of a split build to the prerender command', async () => {
  const endSnapshot = beginSourceSnapshot('/plan', true);
  try {
    const build = await workerBuild();
    setupPrerenderHighlight(build.nuxt, '/plan/parsed-content.sqlite');
    expect(build.rows()).toBe(`${parsedRows}.prerender`);
    expect(await build.configSources()).toHaveLength(1);
    await build.close();
  } finally {
    endSnapshot();
  }
});
