import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it, vi } from 'vitest';

const layerVersion: string = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL('../../../packages/duxt/package.json', import.meta.url)
    ),
    'utf8'
  )
).version;

type Source = Record<string, unknown> & {
  locales?: unknown[];
  refs?: unknown[];
};
afterEach(() => vi.unstubAllEnvs());

/** The site's source list as a build with this environment declares it. */
async function sourcesFor(env: Record<string, string>) {
  for (const name of [
    'DUXT_OFFLINE',
    'DUXT_DOCS_RELEASES',
    'DUXT_DOCS_CHECKOUT'
  ])
    vi.stubEnv(name, env[name]);
  vi.stubEnv('NODE_ENV', 'production');
  vi.resetModules();
  const { siteSources } = await import('../app/site-sources');
  return siteSources as Source[];
}
const remote = (sources: Source[]) =>
  sources.filter(
    (source) =>
      'repo' in source ||
      'refs' in source ||
      'releases' in source ||
      source.locales?.some(
        (locale) => typeof locale === 'object' && 'repo' in locale!
      )
  );
const documentation = (sources: Source[]) =>
  sources
    .filter((source) => !source.slug)
    .map(
      ({ path, version, status, default: isDefault, history, rootLinks }) => ({
        path,
        version,
        status,
        default: isDefault,
        history,
        rootLinks
      })
    );

it('reads every source off this disk under the offline switch', async () => {
  const offline = await sourcesFor({
    DUXT_OFFLINE: '1',
    DUXT_DOCS_CHECKOUT: '1'
  });

  expect(remote(offline)).toEqual([]);
  // The working tree twice, the two releases from the tags `verifyRefs` names.
  expect(documentation(offline)).toEqual([
    { path: 'docs', version: `v${layerVersion}`, default: true },
    { path: 'docs', version: 'main', status: 'upcoming' },
    {
      path: 'apps/www/.data/offline-editions/v0.15.0/docs',
      version: 'v0.15.0',
      status: 'deprecated',
      history: false,
      rootLinks: ['/demo', '/demo/wiki']
    },
    {
      path: 'apps/www/.data/offline-editions/v0.5.0/docs',
      version: 'v0.5.0',
      status: 'deprecated',
      history: false,
      rootLinks: ['/demo', '/demo/wiki']
    },
    { path: 'docs', version: 'checkout', status: 'upcoming' }
  ]);
  const { demoSources } = await import('../../demo/app/site-sources');
  expect(remote(demoSources as Source[])).toEqual([]);
  expect(
    demoSources.find((source) => source.slug === 'terraform')
  ).toMatchObject({
    path: 'apps/demo/fixtures/offline-terraform/docs',
    flavor: 'tfplugindocs',
    name: 'Terraform Provider'
  });
});

it('keeps the release pages on the default edition offline', async () => {
  const [latest] = await sourcesFor({ DUXT_OFFLINE: '1' });
  expect(latest!.generated).toEqual([
    {
      type: 'changelog',
      path: 'CHANGELOG.md',
      label: 'Releases',
      navigation: 'navigation'
    }
  ]);
});

it('downloads its editions and the provider reference without the switch', async () => {
  for (const env of [
    {},
    { DUXT_OFFLINE: '0' },
    { DUXT_DOCS_RELEASES: 'few' }
  ]) {
    const sources = remote(await sourcesFor(env));
    expect(
      sources.map((source) => source.repo),
      JSON.stringify(env)
    ).toEqual(['kirchDev/duxt', 'kirchDev/duxt']);
    const { demoSources } = await import('../../demo/app/site-sources');
    expect(remote(demoSources as Source[])).toMatchObject([
      { repo: 'kirchDev/terraform-provider-linear', slug: 'terraform' }
    ]);
    const [releases, main] = sources;
    expect(releases!.rootLinks).toEqual(['/demo', '/demo/wiki']);
    expect(main!.refs).toEqual([{ branch: 'main', status: 'upcoming' }]);
    expect(main!.rootLinks).toBeUndefined();
  }
});
