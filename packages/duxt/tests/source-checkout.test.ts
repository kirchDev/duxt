import { execFileSync, spawn } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { createServer, request, type Server } from 'node:http';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineCollection } from '@nuxt/content';
import { loadNuxt } from 'nuxt/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { linkFixtureDependencies } from './fixtures/dependencies';
import { beginSourceSnapshot } from '../build/prerender/source-snapshot';
import { prepareTogether } from '../build/sources/source-checkout';
import { duxtSources } from '../build/sources/sources';
import { duxtSourcesCache } from '../build/sources/sources-cache';

/**
 * Against a real remote and Content's own download, because the defect is in
 * what that download does to a directory it has already filled.
 */

// Content normally initializes schema converters during Nuxt module setup.
vi.mock('@nuxt/content', async (importOriginal) => {
  const content = await importOriginal<typeof import('@nuxt/content')>();
  return {
    ...content,
    defineCollection: (
      collection: Parameters<typeof content.defineCollection>[0]
    ) => content.defineCollection({ ...collection, schema: undefined })
  };
});

vi.mock('@nuxtjs/sitemap/content', () => ({
  defineSitemapSchema: ({ z }: { z: typeof import('@nuxt/content').z }) =>
    z.object({})
}));

// A hook's GIT_DIR would point every command below at the outer repository.
const env = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))
  ),
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null'
};

let root: string;
let remote: string;
let server: Server;
let url: string;
/** What reached the remote, and a gate a test may put in front of it. */
let requests: string[];
let gate: () => Promise<void>;
/** A repository that wants a token, and how often it was asked without one. */
let closed: string | undefined;
let refused: number;

const git = (...args: string[]) =>
  execFileSync('git', ['-C', remote, ...args], { env, encoding: 'utf8' });

function commit(message: string) {
  git('add', '-A');
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.com',
    'commit',
    '-qm',
    message
  );
}

/** `git http-backend`, which speaks CGI, behind a Node server. */
function serve(): Server {
  return createServer(async (request, response) => {
    const { pathname, search } = new URL(request.url!, 'http://localhost');
    requests.push(pathname);
    await gate();
    if (pathname.startsWith(`/${closed}/`) && !request.headers.authorization) {
      refused++;
      response.writeHead(401).end();
      return;
    }
    const child = spawn('git', ['http-backend'], {
      env: {
        ...env,
        GIT_PROJECT_ROOT: join(root, 'remotes'),
        GIT_HTTP_EXPORT_ALL: '1',
        GIT_PROTOCOL: String(request.headers['git-protocol'] ?? ''),
        PATH_INFO: pathname,
        QUERY_STRING: search.slice(1),
        REQUEST_METHOD: request.method!,
        CONTENT_TYPE: request.headers['content-type'] ?? '',
        CONTENT_LENGTH: request.headers['content-length'] ?? ''
      }
    });
    request.pipe(child.stdin);
    const chunks: Buffer[] = [];
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.on('close', () => {
      const output = Buffer.concat(chunks);
      const end = output.indexOf('\r\n\r\n');
      for (const line of output.subarray(0, end).toString().split('\r\n')) {
        const [name, value] = line.split(': ');
        if (name === 'Status') response.statusCode = Number.parseInt(value!);
        else if (name && value) response.setHeader(name, value);
      }
      response.end(output.subarray(end + 4));
    });
  });
}

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'duxt-source-checkout-'));
  remote = join(root, 'remotes/owner/project');
  mkdirSync(join(remote, 'docs'), { recursive: true });
  git('init', '-q', '-b', 'main');
  writeFileSync(join(remote, 'docs/index.md'), '# First');
  writeFileSync(join(remote, 'docs/removed.md'), '# Removed later');
  commit('first');

  requests = [];
  gate = async () => {};
  closed = undefined;
  refused = 0;
  server = serve();
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/owner/project`;
});

afterEach(async () => {
  await new Promise((done) => server.close(done));
  rmSync(root, { recursive: true, force: true });
});

/** One build: fresh collections over whatever the last build downloaded. */
async function build(ref: { branch: string } | { tag: string }) {
  const collections = duxtSources([{ repo: url, path: 'docs', refs: [ref] }]);
  const source = Object.values(collections)[0]!.source![0]!;
  await source.prepare!({ rootDir: join(root, 'site') });
  return { cwd: source.cwd, keys: (await source.getKeys!()).sort() };
}

function moveMain() {
  writeFileSync(join(remote, 'docs/index.md'), '# Second');
  writeFileSync(join(remote, 'docs/added.md'), '# Added');
  rmSync(join(remote, 'docs/removed.md'));
  commit('second');
}

it('reads the new pages of a branch that moved since the last download', async () => {
  expect((await build({ branch: 'main' })).keys).toEqual([
    'index.md',
    'removed.md'
  ]);

  moveMain();

  const { cwd, keys } = await build({ branch: 'main' });
  expect(keys).toEqual(['added.md', 'index.md']);
  expect(readFileSync(join(cwd, 'docs/index.md'), 'utf8')).toBe('# Second');
});

it.each([
  ['a tag', []],
  ['an annotated tag', ['-a', '-m', 'Release']]
])('reads the new pages of %s that moved', async (_, options) => {
  const tag = () =>
    git(
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.com',
      'tag',
      '-f',
      ...options,
      'v1'
    );
  tag();
  await build({ tag: 'v1' });

  moveMain();
  tag();

  const { cwd, keys } = await build({ tag: 'v1' });
  expect(keys).toEqual(['added.md', 'index.md']);
  expect(readFileSync(join(cwd, 'docs/index.md'), 'utf8')).toBe('# Second');
});

it('repairs a download that already records the commit it does not hold', async () => {
  const { cwd } = await build({ branch: 'main' });
  moveMain();
  const file = join(cwd, '.content.cache.json');
  const cache = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(
    file,
    JSON.stringify({ ...cache, hash: git('rev-parse', 'main').trim() })
  );

  expect((await build({ branch: 'main' })).keys).toEqual([
    'added.md',
    'index.md'
  ]);
});

it('keeps an unchanged branch and an annotated tag without downloading again', async () => {
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.com',
    'tag',
    '-am',
    'v1.0.0',
    'v1.0.0'
  );

  for (const ref of [{ branch: 'main' }, { tag: 'v1.0.0' }]) {
    const { cwd } = await build(ref);
    const marker = join(cwd, 'kept');
    writeFileSync(marker, '');
    await build(ref);
    expect(existsSync(marker), JSON.stringify(ref)).toBe(true);
  }
});

describe('the folders a CI run may keep', () => {
  // Content names a folder after the address, so it has to read a real one.
  const repo = 'https://example.com/owner/project';
  const site = () => join(root, 'site');
  const downloads = () => join(site(), '.data/content');
  const refs = [
    { branch: 'main' },
    { branch: 'docs/next' },
    { tag: 'v1.0.0' },
    { tag: 'project@v2.0.0' }
  ];

  beforeEach(() => {
    const { port } = server.address() as AddressInfo;
    const here = { protocol: 'http:', hostname: '127.0.0.1', port };
    vi.spyOn(https, 'request').mockImplementation(((
      options: https.RequestOptions,
      done: Parameters<typeof request>[1]
    ) => request({ ...options, ...here, agent: undefined }, done)) as never);
    const ask = fetch;
    vi.stubGlobal('fetch', (address: string, options?: RequestInit) =>
      ask(
        address.replace('https://example.com', `http://127.0.0.1:${port}`),
        options
      )
    );
    git('branch', 'docs/next');
    git('tag', 'v1.0.0');
    git('tag', 'project@v2.0.0');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    ['every ref', { repo, path: 'docs', refs }],
    ['no ref', { repo, path: 'docs' }],
    ['a suffix', { repo: `${repo}.git`, path: 'docs', refs: [refs[2]!] }]
  ])('are the ones Content fills for %s', async (_, source) => {
    if (source.repo.endsWith('.git')) symlinkSync(remote, `${remote}.git`);
    const collections = duxtSources([source]);
    for (const { source: inputs } of Object.values(collections)) {
      for (const input of inputs!) await input.prepare!({ rootDir: site() });
    }
    writeFileSync(join(downloads(), 'contents.sqlite'), '');
    mkdirSync(join(downloads(), 'example.com-owner-other-main'));

    const { verified, paths } = await duxtSourcesCache(
      { rootDir: site() },
      { sources: [source] }
    );
    expect(verified).toBe(true);
    expect(paths).toEqual(
      readdirSync(downloads())
        .filter(
          (name) => !name.startsWith('contents') && !name.includes('-other-')
        )
        .sort()
        .map((name) => join(downloads(), name))
    );
  });

  it('are none while the repository wants a sign-in', async () => {
    closed = 'owner/project';
    const { cacheable, paths } = await duxtSourcesCache(
      { rootDir: site() },
      { sources: [{ repo, path: 'docs', refs: [refs[2]!] }] }
    );
    expect(refused).toBe(1);
    expect({ cacheable, paths }).toEqual({ cacheable: false, paths: [] });
  });
});

describe('several checkouts of one site', () => {
  const site = () => ({ rootDir: join(root, 'site') });
  const tag = (name: string, text = name) => {
    writeFileSync(join(remote, 'docs/index.md'), `# ${text}`);
    commit(name);
    git('tag', name);
  };
  const read = (source: { cwd: string }) =>
    readFileSync(join(source.cwd, 'docs/index.md'), 'utf8');
  /** One build's sources in the order Content reads them. */
  const sourcesOf = (...input: Parameters<typeof duxtSources>) => {
    const collections = duxtSources(...input);
    const sources = Object.values(collections).flatMap(({ source }) => source!);
    prepareTogether(collections, () => sources);
    return sources;
  };

  /** The most requests that are ever open at the same time. */
  const overlap = () => {
    let open = 0;
    let most = 0;
    gate = async () => {
      most = Math.max(most, ++open);
      await new Promise((resolve) => setTimeout(resolve, 20));
      open--;
    };
    return () => most;
  };

  it('prepares them together at the first source, each once for all that read it', async () => {
    const tags = ['v1.0.0', 'v2.0.0', 'v3.0.0', 'v4.0.0', 'v5.0.0', 'v6.0.0'];
    for (const name of tags) tag(name);
    mkdirSync(join(remote, 'docs/de'));
    tag('v7.0.0');
    const sources = sourcesOf([
      {
        repo: url,
        path: 'docs',
        refs: [
          { branch: 'main' },
          ...[...tags, 'v7.0.0'].map((name) => ({ tag: name }))
        ],
        locales: ['en', { locale: 'de', path: 'docs/de' }]
      }
    ]);
    expect(sources.length).toBeGreaterThan(16);
    expect(requests).toEqual([]);

    // Opens shortly after six wait, or shows that they never will.
    let waiting = 0;
    let most = 0;
    let open = () => {};
    const opened = new Promise<void>((resolve) => (open = resolve));
    const late = setTimeout(open, 5_000);
    gate = async () => {
      most = Math.max(most, ++waiting);
      if (waiting === 6) setTimeout(open, 50);
      await opened;
      waiting--;
    };
    await sources[0]!.prepare!(site());
    clearTimeout(late);
    expect(most).toBe(6);
    // Each of eight checkouts is looked up and cloned, and one is looked up
    // again for the partials, which name no ref for `main`.
    expect(requests.filter((path) => path.endsWith('/info/refs'))).toHaveLength(
      17
    );

    // Content hashes a collection with its directory right before it asks.
    expect(sources.slice(1).filter(({ cwd }) => cwd)).toEqual([]);

    const asked = requests.length;
    for (const source of sources) await source.prepare!(site());
    expect(requests).toHaveLength(asked);
    for (const source of sources) {
      const { tag: name = 'v7.0.0' } = Object(source.repository);
      expect(read(source)).toBe(`# ${name}`);
    }
  });

  it('asks nothing for a collection that Content does not read', async () => {
    tag('v1.0.0');
    tag('v2.0.0');
    const collections = duxtSources([
      {
        repo: url,
        path: 'docs',
        refs: [{ branch: 'main' }, { tag: 'v1.0.0' }, { tag: 'v2.0.0' }]
      }
    ]);
    const sources = Object.values(collections).flatMap(({ source }) => source!);
    const of = (name: string) =>
      sources.filter(({ repository }) => Object(repository).tag === name);
    expect(of('v1.0.0')).toHaveLength(1);
    const used = sources.filter((source) => !of('v1.0.0').includes(source));
    prepareTogether(collections, () => used);

    for (const source of used) await source.prepare!(site());
    expect(readdirSync(join(root, 'site/.data/content'))).toEqual([
      expect.stringMatching(/-main$/),
      expect.stringMatching(/-tag-v2\.0\.0$/)
    ]);

    // One that Content reads after all still gets its pages.
    await of('v1.0.0')[0]!.prepare!(site());
    expect(read(of('v1.0.0')[0]!)).toBe('# v1.0.0');
  });

  it("keeps Content's order where a site reads the same directory", async () => {
    tag('v1.0.0');
    const own = defineCollection({
      type: 'page',
      source: {
        repository: { url, branch: 'main', auth: { token: 'x' } },
        include: 'docs/**'
      }
    }).source![0]!;
    // Downloaded with the token before, so no other address can refresh it.
    await own.prepare!(site());
    moveMain();

    const collections = duxtSources([
      { repo: url, path: 'docs', refs: [{ tag: 'v1.0.0' }] }
    ]);
    const [pages, partials] = Object.values(collections).flatMap(
      ({ source }) => source!
    );
    const used = [pages!, own, partials!];
    prepareTogether(collections, () => used);

    for (const source of used) await source.prepare!(site());
    expect(read(pages!)).toBe('# v1.0.0');
    expect(read(partials!)).toBe('# Second');
  });

  it('leaves a repository to the collection a site declares for it', async () => {
    // In a real build, for the layer learns from Content what it reads.
    tag('v1.0.0');
    cpSync(remote, join(root, 'remotes/owner/open'), { recursive: true });
    closed = 'owner/project';
    const layer = fileURLToPath(new URL('..', import.meta.url));
    const cwd = site().rootDir;
    mkdirSync(join(cwd, 'app'), { recursive: true });
    linkFixtureDependencies(cwd);
    writeFileSync(
      join(cwd, 'nuxt.config.ts'),
      `export default ${JSON.stringify({ extends: [layer], telemetry: false })}`
    );
    const refs = [{ branch: 'main' }];
    writeFileSync(
      join(cwd, 'app/app.config.ts'),
      `export default ${JSON.stringify({
        duxt: {
          sources: [
            {
              repo: url.replace('project', 'open'),
              path: 'docs',
              refs: [...refs, { tag: 'v1.0.0' }]
            },
            { repo: url, path: 'docs', slug: 'closed', refs }
          ]
        }
      })}`
    );
    writeFileSync(
      join(cwd, 'content.config.ts'),
      `import { defineCollection, defineContentConfig } from '@nuxt/content';
      const repository = { url: '${url}', branch: 'main', auth: { token: 'x' } };
      const collection = (source) => defineCollection({ type: 'page', source });
      export default defineContentConfig({
        collections: {
          docs_closed: collection({ repository, include: 'docs/**' }),
          // The layer's reads every repository, this one without its token.
          duxt_partials: collection({ include: 'none/**' })
        }
      });`
    );
    const build = async () => {
      const nuxt = await loadNuxt({ cwd, overrides: { logLevel: 'silent' } });
      await nuxt.close();
    };

    const most = overlap();
    await build();
    expect(most()).toBeGreaterThan(1);
    moveMain();
    await build();
    expect(refused).toBe(0);
  });

  it('fails at the source that names a missing tag, and at no other', async () => {
    tag('v1.0.0');
    const sources = sourcesOf([
      {
        repo: url,
        path: 'docs',
        refs: [{ tag: 'v1.0.0' }, { tag: 'v0.1.0' }, { branch: 'main' }]
      }
    ]);
    const gone = ({ repository }: (typeof sources)[number]) =>
      Object(repository).tag === 'v0.1.0';

    for (const source of sources.filter((source) => !gone(source))) {
      await source.prepare!(site());
      expect(read(source)).toBe('# v1.0.0');
    }
    await expect(sources.find(gone)!.prepare!(site())).rejects.toThrow();
  });

  it.each([
    ['with its suffix', 'owner/project.git'],
    ['in other letters', 'Owner/Project']
  ])('writes one directory in turns for an address %s', async (_, spelling) => {
    const alias = join(root, 'remotes', spelling);
    mkdirSync(join(alias, '..'), { recursive: true });
    if (!existsSync(alias)) symlinkSync(remote, alias);
    const sources = sourcesOf([
      { repo: url, path: 'docs', refs: [{ branch: 'main' }] },
      {
        repo: url.replace('owner/project', spelling),
        path: 'docs',
        slug: 'again'
      }
    ]);

    const most = overlap();
    for (const source of sources) {
      await source.prepare!(site());
      expect(read(source)).toBe('# First');
    }
    expect(most()).toBe(1);
  });

  it('leaves an address with a branch in it to its own turn', async () => {
    git('branch', 'dev');
    const sources = sourcesOf([
      { repo: url, path: 'docs', refs: [{ branch: 'dev' }] },
      // Content puts this one into the same directory.
      { repo: `${url}/tree/dev`, path: 'docs', slug: 'again' }
    ]);

    await sources[0]!.prepare!(site());
    // The pages from `dev` and the partials from `main`, looked up and cloned.
    expect(requests.filter((path) => path.endsWith('/info/refs'))).toHaveLength(
      4
    );
    for (const source of sources) {
      await source.prepare!(site());
      expect(read(source)).toBe('# First');
    }
  });

  it('still fails where two repositories get one directory', async () => {
    // Content names both `…-a-b-c-main`, and refuses the second.
    const repos = ['a/b-c', 'a-b/c'];
    for (const repo of repos) {
      tag(`of-${repo}`);
      cpSync(remote, join(root, 'remotes', repo), { recursive: true });
    }
    const [first, second] = sourcesOf(
      repos.map((repo) => ({
        repo: url.replace('owner/project', repo),
        path: 'docs',
        refs: [{ branch: 'main' }]
      }))
    );

    const most = overlap();
    await first!.prepare!(site());
    expect(most()).toBe(1);
    expect(read(first!)).toBe('# of-a/b-c');
    await expect(second!.prepare!(site())).rejects.toThrow('already exists');
  });

  it('hands every job of a split build the checkouts of its inventory', async () => {
    tag('v1.0.0');
    const input = [
      {
        repo: url,
        path: 'docs',
        refs: [{ branch: 'main' }, { tag: 'v1.0.0' }]
      }
    ];
    const plan = join(root, 'plan');
    mkdirSync(plan);
    writeFileSync(join(plan, 'source-tags.json'), '{}');

    for (const capture of [true, false]) {
      const end = beginSourceSnapshot(plan, capture);
      try {
        for (const source of sourcesOf(input)) {
          await source.prepare!(site());
          expect(source.cwd.startsWith(join(plan, 'sources'))).toBe(true);
          expect(read(source)).toBe('# v1.0.0');
        }
      } finally {
        end();
      }
      // A later job has the snapshot and no remote.
      requests = [];
      gate = async () => {
        throw new Error('A job after the inventory asked the remote.');
      };
    }
    expect(requests).toEqual([]);
  });
});
