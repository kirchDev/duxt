import { execFileSync, spawn } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { beginSourceSnapshot } from '../build/prerender/source-snapshot';
import { prepareTogether } from '../build/sources/source-checkout';
import { duxtSources } from '../build/sources/sources';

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
  const sourcesOf = (...input: Parameters<typeof duxtSources>) =>
    Object.values(prepareTogether(duxtSources(...input))).flatMap(
      ({ source }) => source!
    );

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

  it('does so for the collections the layer hands to Content', async () => {
    tag('v1.0.0');
    const rootDir = site().rootDir;
    mkdirSync(rootDir);
    writeFileSync(
      join(rootDir, 'app.config.ts'),
      `export default ${JSON.stringify({
        duxt: {
          sources: [
            {
              repo: url,
              path: 'docs',
              refs: [{ branch: 'main' }, { tag: 'v1.0.0' }]
            }
          ]
        }
      })}`
    );
    const from = vi.spyOn(process, 'cwd').mockReturnValue(rootDir);
    try {
      const { default: config } = await import('../content.config');
      const sources = Object.values(config.collections).flatMap(
        ({ source }) => source ?? []
      );
      await sources[0]!.prepare!(site());

      const asked = requests.length;
      for (const source of sources) await source.prepare!(site());
      expect(sources.map(read)).toEqual(sources.map(() => '# v1.0.0'));
      expect(requests).toHaveLength(asked);
    } finally {
      from.mockRestore();
    }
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
