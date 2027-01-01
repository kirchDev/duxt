import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Nuxt } from 'nuxt/schema';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { setWorkerBuildId } from '../scripts/worker-build-id.ts';

let root: string;
let checkouts: [string, string];

/** A repository at `dir` with one more commit, made in the given second. */
function commit(dir: string, second: number) {
  mkdirSync(join(dir, 'docs'), { recursive: true });
  writeFileSync(join(dir, 'docs/index.md'), `# ${second}\n`);
  const git = (...args: string[]) =>
    execFileSync('git', args, {
      cwd: dir,
      env: {
        ...process.env,
        GIT_AUTHOR_DATE: `${second} +0000`,
        GIT_COMMITTER_DATE: `${second} +0000`
      }
    });
  git('init', '-q');
  git('add', '-A');
  git(
    ...['user.name=Test', 'user.email=test@example.org', 'commit.gpgsign=false']
      .map((setting) => ['-c', setting])
      .flat(),
    'commit',
    '-q',
    '-m',
    'docs: change'
  );
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-worker-id-'));
  writeFileSync(join(root, '.gitignore'), '.data\n');
  checkouts = [join(root, '.data/first'), join(root, '.data/second')];
  commit(root, 1_700_000_000);
  commit(checkouts[0], 1_700_000_200);
  commit(checkouts[1], 1_700_000_100);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function site(dump: object = { docs: ['INSERT one'] }) {
  const manifest = {
    dump,
    collections: [...checkouts, checkouts[0]].map((cwd, index) => ({
      name: `docs_${index}`,
      source: [{ cwd, prefix: '', repository: 'https://example.org/docs' }]
    }))
  };
  return {
    options: {
      rootDir: root,
      buildId: 'own',
      runtimeConfig: { app: { buildId: 'own' } },
      build: {
        templates: [{ filename: 'content/manifest.ts', options: { manifest } }]
      }
    }
  } as unknown as Nuxt;
}

const ids = ({ options }: Nuxt) => [
  options.buildId,
  options.runtimeConfig.app.buildId
];

it('reads only the date of a split build, which has an id of its own', () => {
  const unread = {
    docs: {
      toJSON() {
        throw new Error('The dump was read for an id nobody uses.');
      }
    }
  };
  const nuxt = site(unread);
  expect(setWorkerBuildId(nuxt, false)).toBe('2023-11-14T22:16:40.000Z');
  expect(ids(nuxt)).toEqual(['own', 'own']);
  commit(root, 1_700_000_300);
  expect(setWorkerBuildId(nuxt, false)).toBe('2023-11-14T22:18:20.000Z');
  // The id of any other build covers the dump.
  expect(() => setWorkerBuildId(nuxt)).toThrow('nobody uses');
  expect(() => setWorkerBuildId(site({}), false)).toThrow('build manifest');
});

it('follows the files, the dump and every checkout in the id of any other build', () => {
  const id = (dump?: object) => {
    const nuxt = site(dump);
    setWorkerBuildId(nuxt);
    const [id, runtime] = ids(nuxt);
    expect(runtime).toBe(id);
    return id;
  };
  // Later than every commit of a checkout, so that no date tells them apart.
  commit(root, 1_700_000_900);
  const seen = [id()];
  expect(id()).toBe(seen[0]);
  seen.push(id({ docs: ['INSERT two'] }));
  writeFileSync(join(root, 'docs/index.md'), '# Edited\n');
  seen.push(id());
  for (const checkout of checkouts) {
    commit(checkout, 1_700_000_300);
    seen.push(id());
  }
  expect(new Set(seen).size).toBe(5);
});
