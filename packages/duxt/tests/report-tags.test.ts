import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { runWithNuxtContext } from 'nuxt/kit';
import type { Nuxt } from '@nuxt/schema';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import duxtConfig from '../modules/config';
import { duxtReport, duxtReportOutput } from '../build/cli/report';
import { forgetSourceTags } from '../build/sources/sources-git';

/**
 * The race behind a red Adapters run: the build read the tags, the release
 * workflow published the next one, and the report asked git again.
 */
let root: string;
let site: string;
let remote: string;

const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
    cwd: remote,
    stdio: 'pipe'
  });
const commit = () => git('commit', '--quiet', '--allow-empty', '-m', 'next');
const publish = (tag: string) => git('tag', tag);
const withdraw = (tag: string) => git('tag', '--delete', tag);
const receipt = () => join(site, '.data/duxt/source-tags.json');
const cache = (directory = site) =>
  join(directory, '.data/content/contents.sqlite');

/** git reads the local repository wherever this address is asked for. */
function serve(address: string) {
  vi.stubEnv('GIT_CONFIG_COUNT', '1');
  vi.stubEnv('GIT_CONFIG_KEY_0', `url.${remote}.insteadOf`);
  vi.stubEnv('GIT_CONFIG_VALUE_0', address);
}

function configureSources(
  sources: Record<string, unknown>[],
  directory = site
) {
  mkdirSync(join(directory, 'app'), { recursive: true });
  const config = { sources, sourceOptions: { defaultRef: 'latest' } };
  writeFileSync(
    join(directory, 'app/app.config.ts'),
    `export default defineAppConfig({ duxt: ${JSON.stringify(config)} });\n`
  );
}
const configure = (source: Record<string, unknown> = {}, directory = site) =>
  configureSources(
    [
      {
        repo: 'acme/docs',
        releases: { select: 'line' },
        refs: [{ tag: 'latest', default: true }],
        ...source
      }
    ],
    directory
  );

/** One Nuxt run of the real first module, before Content has parsed. */
async function start(options: Record<string, unknown> = {}, directory = site) {
  const hooks = new Map<string, (() => unknown)[]>();
  const srcDir = join(directory, 'app');
  const nuxt = {
    options: {
      rootDir: directory,
      srcDir,
      buildDir: join(directory, '.nuxt'),
      _layers: [{ config: { rootDir: directory, srcDir } }],
      alias: {},
      app: { head: {} },
      appConfig: {},
      build: { templates: [], transpile: [] },
      css: [],
      runtimeConfig: { public: {} },
      vite: {},
      ...options
    },
    hook: (name: string, handler: () => unknown) =>
      hooks.set(name, [...(hooks.get(name) ?? []), handler])
  } as unknown as Nuxt;

  await runWithNuxtContext(nuxt, () => duxtConfig({}, nuxt));
  const { resolvedSources } = nuxt.options.appConfig.duxt as {
    resolvedSources: { collection: string }[];
  };
  return {
    collections: resolvedSources.map((source) => source.collection),
    ready: async () => {
      for (const ready of hooks.get('ready') ?? []) await ready();
    }
  };
}

/** What Content leaves behind: one page per collection of the run. */
function parse(collections: string[], directory = site, checksum = 'now') {
  mkdirSync(dirname(cache(directory)), { recursive: true });
  const database = new DatabaseSync(cache(directory));
  database.exec(
    'CREATE TABLE IF NOT EXISTS _development_cache (id TEXT PRIMARY KEY, value TEXT, checksum TEXT)'
  );
  const insert = database.prepare(
    'INSERT OR REPLACE INTO _development_cache VALUES (?, ?, ?)'
  );
  for (const collection of collections) {
    const page = {
      path: '/',
      title: 'Home',
      description: 'The start page.',
      stem: 'index',
      extension: 'md',
      body: { type: 'minimark', value: [] }
    };
    insert.run(`${collection}/index.md`, JSON.stringify(page), checksum);
  }
  database.close();
}

async function build() {
  const run = await start();
  parse(run.collections);
  await run.ready();
}

/** `duxt report --json`, which is a process of its own. */
async function reported(directory = site) {
  forgetSourceTags();
  const data = await duxtReport({ rootDir: directory });
  const { output, exitCode } = duxtReportOutput(data, 'json');
  const { findings } = JSON.parse(output) as Pick<typeof data, 'findings'>;
  const refs = data.sources.map(({ ref }) => ref).sort();
  return { ...findings, exitCode, refs };
}

/** Change what the build wrote down, as a damaged or cut file would. */
function rewrite(
  change: (written: { tags: Record<string, string[]> }) => void
) {
  const written = JSON.parse(readFileSync(receipt(), 'utf8'));
  change(written);
  writeFileSync(receipt(), JSON.stringify(written));
}

const lose = (tag: string) =>
  rewrite(({ tags }) => {
    for (const repo in tags)
      tags[repo] = tags[repo]!.filter((line) => !line.endsWith(tag));
  });

const noPages = (collection: string) =>
  expect.stringMatching(`"${collection}".*contains no pages`);
const buildAgain = (to: string, from: string, repo = 'acme/docs') =>
  `${repo} has published ${to} since this site was built from ${from}. ` +
  'Build the site again to include it.';

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-report-tags-'));
  site = join(root, 'site');
  remote = join(root, 'remote');
  mkdirSync(remote);
  configure();
  // The machine's own git settings may sign tags or rewrite addresses.
  vi.stubEnv('GIT_CONFIG_GLOBAL', '/dev/null');
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  serve('https://github.com/acme/docs');
  git('init', '--quiet');
  commit();
  publish('v0.29.0');
  publish('v0.30.0');
  forgetSourceTags();
});

afterEach(() => {
  vi.unstubAllEnvs();
  forgetSourceTags();
  rmSync(root, { recursive: true, force: true });
});

it('checks the releases that were built and warns of a newer one', async () => {
  await build();
  expect(await reported()).toMatchObject({ warnings: [], exitCode: 0 });

  publish('v0.31.0');

  expect(await reported()).toMatchObject({
    refs: ['v0.29.0', 'v0.30.0'],
    errors: [],
    warnings: [buildAgain('v0.31.0', 'v0.30.0')],
    exitCode: 0
  });
});

it('warns once for a repository among sources without a release', async () => {
  const branch = { repo: 'acme/docs', refs: [{ branch: 'main' }] };
  const releases = { repo: 'acme/docs', releases: { select: 'line' } };
  configureSources([
    releases,
    { ...releases, slug: 'again', path: 'guides' },
    { ...branch, slug: 'next' },
    { path: 'notes', slug: 'notes' }
  ]);
  await build();
  publish('v0.31.0');

  expect(await reported()).toMatchObject({
    errors: [],
    warnings: [buildAgain('v0.31.0', 'v0.30.0')],
    exitCode: 0
  });
});

it('still fails on an empty collection of that build', async () => {
  const run = await start();
  parse(run.collections.filter((name) => name !== 'docs_0_29_x'));
  await run.ready();
  publish('v0.31.0');

  expect(await reported()).toMatchObject({
    errors: [noPages('docs_0_29_x')],
    warnings: [buildAgain('v0.31.0', 'v0.30.0')],
    exitCode: 1
  });
});

it('tells a release that left the selection from one that was withdrawn', async () => {
  // Without `releases` the site publishes its newest release and no other.
  configure({ releases: undefined });
  await build();
  publish('v0.31.0');

  expect(await reported()).toMatchObject({
    refs: ['v0.30.0'],
    warnings: [buildAgain('v0.31.0', 'v0.30.0')]
  });

  withdraw('v0.30.0');

  expect(await reported()).toMatchObject({ refs: ['v0.31.0'], warnings: [] });
});

it.each<[string, () => unknown]>([
  ['a release of that build was withdrawn', () => withdraw('v0.29.0')],
  [
    'a release of that build names another commit',
    () => {
      commit();
      git('tag', '--force', 'v0.29.0');
    }
  ],
  ['the site names other sources', () => configure({ label: 'docs' })],
  [
    'another variant of the site was built since',
    async () => {
      configure({ releases: { select: 'line', min: 'v0.31.0' } });
      await build();
      configure();
    }
  ],
  ['the run after it stopped before Content was done', () => start()],
  [
    'an earlier parse cache was put back',
    () => copyFileSync(join(root, 'earlier.sqlite'), cache())
  ],
  ['the receipt is missing', () => rmSync(receipt())],
  ['the receipt cannot be read', () => writeFileSync(receipt(), '{')],
  [
    'the receipt says nothing about the repository',
    () =>
      rewrite((written) => {
        written.tags = {};
      })
  ],
  [
    'the receipt lists no tag of the repository',
    () =>
      rewrite(({ tags }) => {
        for (const repo in tags) tags[repo] = [];
      })
  ],
  ['the receipt has lost a release', () => lose('v0.29.0')],
  [
    'the receipt has lost a release that was withdrawn since',
    () => {
      withdraw('v0.29.0');
      lose('v0.29.0');
    }
  ],
  ['an older release was published as well', () => publish('v0.28.0')],
  ['a built version got a newer patch as well', () => publish('v0.29.1')]
])('excuses nothing where %s', async (_reason, change) => {
  parse(['docs', 'docs_0_29_x'], site, 'earlier');
  copyFileSync(cache(), join(root, 'earlier.sqlite'));
  await build();
  publish('v0.31.0');
  expect((await reported()).exitCode).toBe(0);

  await change();

  expect(await reported()).toMatchObject({
    errors: expect.arrayContaining([noPages('docs_0_30_x')]),
    warnings: [],
    exitCode: 1
  });
});

it.each([
  ['line', 'docs_0_28_x'],
  ['all', 'docs_v0_28_0']
])(
  'excuses no older release that was published since under "%s"',
  async (select, collection) => {
    configure({ releases: { select } });
    await build();
    publish('v0.28.0');
    const alone = await reported();
    publish('v0.31.0');

    expect(alone).toMatchObject({
      errors: [noPages(collection)],
      warnings: [],
      exitCode: 1
    });
    expect(await reported()).toMatchObject({ warnings: [], exitCode: 1 });
  }
);

it('excuses no change to the releases that lead to a built version', async () => {
  publish('v0.30.2');
  await build();
  publish('v0.31.0');
  expect((await reported()).exitCode).toBe(0);

  // v0.30.0 and now v0.30.1 redirect to the version v0.30.2 is published as.
  publish('v0.30.1');

  expect(await reported()).toMatchObject({ warnings: [], exitCode: 1 });

  withdraw('v0.30.1');
  withdraw('v0.30.0');
  lose('v0.30.0');

  expect(await reported()).toMatchObject({ warnings: [], exitCode: 1 });
});

it('takes no notice of tags the source does not publish', async () => {
  configure({
    releases: { select: 'line', min: 'v0.29.0' },
    tagComponent: 'docs'
  });
  publish('docs@v0.29.0');
  publish('docs@v0.30.0');
  await build();
  publish('docs@v0.31.0');
  for (const tag of ['docs@v0.1.0', 'docs@v0.30.1-rc.1', 'cli@v0.30.5', 'next'])
    publish(tag);

  expect(await reported()).toMatchObject({
    refs: ['docs@v0.29.0', 'docs@v0.30.0'],
    warnings: [buildAgain('docs@v0.31.0', 'docs@v0.30.0')],
    exitCode: 0
  });
});

it("excuses nothing for the site's own tags, which name no commit", async () => {
  vi.stubEnv('GIT_DIR', join(remote, '.git'));
  configure({ repo: undefined, locales: [{ code: 'en', repo: 'acme/docs' }] });
  await build();
  expect((await reported()).exitCode).toBe(0);
  publish('v0.31.0');

  expect(await reported()).toMatchObject({ warnings: [], exitCode: 1 });
});

it('still fails when the repository cannot be read', async () => {
  await build();
  publish('v0.31.0');
  expect((await reported()).exitCode).toBe(0);

  rmSync(remote, { recursive: true });

  await expect(reported()).rejects.toThrow(
    /acme\/docs could not read its tags/
  );
});

it('describes the later of two builds in one process', async () => {
  await build();
  publish('v0.31.0');
  await build();

  expect(await reported()).toMatchObject({
    refs: ['v0.29.0', 'v0.30.0', 'v0.31.0'],
    errors: [],
    warnings: [],
    exitCode: 0
  });
});

it('vouches for no build that another in its process has overlapped', async () => {
  const other = join(root, 'other');
  configure({}, other);

  const first = await start();
  publish('v0.31.0');
  const second = await start({}, other);
  parse(first.collections);
  await first.ready();
  parse(second.collections, other);
  await second.ready();
  publish('v0.32.0');

  expect(await reported()).toMatchObject({ warnings: [], exitCode: 1 });
  expect(await reported(other)).toMatchObject({
    warnings: [buildAgain('v0.32.0', 'v0.31.0')],
    exitCode: 0
  });
});

it('keeps the receipt of the last parse through nuxt prepare', async () => {
  await build();
  publish('v0.31.0');
  const prepare = await start({ _prepare: true });
  await prepare.ready();

  expect((await reported()).refs).toEqual(['v0.29.0', 'v0.30.0']);
});

it('prints and stores no credential of a source', async () => {
  const repo = 'https://reader:s3cret@git.example.com/acme/docs';
  serve(repo);
  configure({ repo });
  await build();
  publish('v0.31.0');

  expect((await reported()).warnings).toEqual([
    buildAgain('v0.31.0', 'v0.30.0', 'https://git.example.com/acme/docs')
  ]);
  const written = readFileSync(receipt(), 'utf8');
  expect(written).toContain('v0.30.0');
  expect(written).not.toMatch(/reader|s3cret|acme/);

  const data = await duxtReport({ rootDir: site });
  for (const format of ['markdown', 'json'] as const) {
    const { output } = duxtReportOutput(data, format);
    expect(output).toContain('https://git.example.com/acme/docs');
    expect(output).not.toMatch(/reader|s3cret/);
  }

  rmSync(remote, { recursive: true });
  const { message } = await reported().catch((error: Error) => error);
  expect(message).toContain('https://git.example.com/acme/docs could not read');
  expect(message).not.toMatch(/reader|s3cret/);
});
