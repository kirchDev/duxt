import { execFileSync, spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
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
  return createServer((request, response) => {
    const { pathname, search } = new URL(request.url!, 'http://localhost');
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
