import { fileURLToPath } from 'node:url';
import { afterEach, expect, test, vi } from 'vitest';
import { loadNuxtConfig } from 'nuxt/kit';
import { duxtManifest } from '../../../packages/duxt/build/sections/sections-resolve';
import { searchSources } from '../../../packages/duxt/app/utils/search-scope';
import { readDuxtBuildConfig } from '../../../packages/duxt/build/config/duxt-app-config';

const rootDir = fileURLToPath(new URL('../', import.meta.url));
afterEach(() => vi.unstubAllEnvs());

async function site(preset: string, cwd = rootDir) {
  vi.stubEnv('NITRO_PRESET', preset);
  const config = await loadNuxtConfig({ cwd });
  const directories = config._layers
    .flatMap((layer) => [layer.config.rootDir, layer.config.srcDir])
    .filter((directory): directory is string => Boolean(directory));
  const content = readDuxtBuildConfig(directories);
  return { config, content };
}

test('docs Worker excludes the internal fixtures and the public demo', async () => {
  const { config, content } = await site('cloudflare-module');
  expect
    .soft(content?.sources?.map((source) => source.slug))
    .not.toContain('demo/wiki');
  for (const slug of ['wiki', 'page-types', 'extension-fixture'])
    expect(content?.sources?.map((source) => source.slug)).not.toContain(slug);
  expect(
    config._layers.some((layer) => layer.cwd.includes('wiki-fixture'))
  ).toBe(false);
  expect(
    config._layers.some((layer) => layer.cwd.includes('build-extension'))
  ).toBe(false);
});

test('docs Worker includes the API reference layer for the landing client', async () => {
  const { config } = await site('cloudflare-module');
  expect(
    config._layers.some((layer) => layer.cwd.endsWith('/duxt-api-reference'))
  ).toBe(true);
});

test('the latest release owns the root when a historical line resolves first', async () => {
  const { content } = await site('cloudflare-module');
  const manifest = duxtManifest(
    [
      {
        repo: 'kirchDev/duxt',
        path: 'docs',
        refs: [
          { tag: 'duxt@v0.24.1', label: '0.24.x' },
          { tag: 'duxt@v0.25.0', label: '0.25.x', default: true },
          { branch: 'main' }
        ]
      }
    ],
    content?.sourceOptions
  );
  expect(manifest.map(({ prefix, version }) => ({ prefix, version }))).toEqual([
    { prefix: '/0.24.x', version: '0.24.x' },
    { prefix: '', version: '0.25.x' },
    { prefix: '/main', version: 'main' }
  ]);
});

test('the ordinary gate build keeps both fixture layers and their sources', async () => {
  const { config, content } = await site('node-server');
  expect(content?.sources?.map((source) => source.slug)).toEqual(
    expect.arrayContaining([
      'fixture-reference',
      'wiki',
      'page-types',
      'extension-fixture'
    ])
  );
  expect(
    config._layers.some((layer) => layer.cwd.includes('wiki-fixture'))
  ).toBe(true);
  expect(
    config._layers.some((layer) => layer.cwd.includes('build-extension'))
  ).toBe(true);
});

test('the reader-facing wiki has its own search scope and display name', async () => {
  const { content } = await site(
    'node-server',
    fileURLToPath(new URL('../../demo/', import.meta.url))
  );
  expect(
    content?.sources?.find((source) => source.slug === 'wiki')
  ).toMatchObject({
    path: 'apps/demo/content/wiki',
    locales: ['en-GB', { locale: 'de', path: 'apps/demo/content/wiki-de' }]
  });
  const manifest = duxtManifest(
    content?.sources ?? [],
    content?.sourceOptions,
    content?.sectionTypes
  );
  const current = manifest.find(
    (source) => source.prefix === '/docs' && source.isDefaultLocale
  );
  const active = searchSources(manifest, current, 'en-GB');
  expect(active.map(({ prefix }) => prefix)).toEqual(
    expect.arrayContaining([
      '/docs',
      '/openapi',
      '/bruno',
      '/changelog',
      '/terraform'
    ])
  );
  expect(active.find(({ prefix }) => prefix === '/docs')?.name).toMatchObject({
    'en-GB': 'Demo documentation'
  });
  expect(active.find(({ prefix }) => prefix === '/terraform')?.name).toBe(
    'Terraform Provider'
  );
  expect(active.filter((source) => source.repo === 'wiki')).toMatchObject([
    { prefix: '/wiki', name: { 'en-GB': 'Lumen field guide' } }
  ]);
});
