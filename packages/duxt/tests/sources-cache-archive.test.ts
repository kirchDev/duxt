import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  duxtSourcesCacheKey,
  duxtSourcesCachePaths
} from '../build/sources/sources-cache';

/**
 * What the cache action makes of the list: it resolves the globs and hands the
 * matches to tar, which takes a directory with everything below it.
 */
const site = 'apps/www';
const content = `${site}/.data/content`;
/** The list every layer up to 0.31 prints, and its workflow saves under. */
const listedBefore = [
  content,
  `!${content}/contents.sqlite`,
  `!${content}/contents.sqlite-wal`,
  `!${content}/contents.sqlite-shm`,
  `!${content}/contents.sqlite.prerender*`
];

const downloads = {
  'acme-docs-v1.0.0/docs/guide.md': 0o644,
  'acme-docs-v1.0.0/.content.cache.json': 0o644,
  // Git writes its objects read-only.
  'acme-docs-v1.0.0/.git/objects/pack/pack-1.pack': 0o444,
  // A repository may publish a file of this name.
  'acme-docs-v1.0.0/fixtures/contents.sqlite': 0o644,
  'acme-docs-main/docs/première page.md': 0o644,
  '.marker': 0o644
};
const rows = ['contents.sqlite', 'contents.sqlite.prerender'].flatMap((file) =>
  ['', '-journal', '-wal', '-shm'].map((suffix) => file + suffix)
);

let root: string;
let workspace: string;

const write = (file: string, mode = 0o644) => {
  const path = join(workspace, content, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, file);
  chmodSync(path, mode);
};

/** Every file below the content folder with its text and its mode. */
const files = (directory: string) =>
  Object.fromEntries(
    readdirSync(join(directory, content), { recursive: true, encoding: 'utf8' })
      .map((name) => [name, join(directory, content, name)] as const)
      .filter(([, path]) => lstatSync(path).isFile())
      .map(([name, path]) => [
        name,
        [readFileSync(path, 'utf8'), lstatSync(path).mode & 0o777]
      ])
  );
const downloaded = Object.fromEntries(
  Object.entries(downloads).map(([name, mode]) => [name, [name, mode]])
);

/**
 * The paths `actions/cache` takes for a list, by the rules the list uses: a
 * plain path is that path, one `*` is any text within the last name, leading
 * dots included, and `!` takes back what a line above it matched. Any other
 * sign fails, because a guess could hide what the action packs.
 */
function matched(list: string[]) {
  const taken = new Set<string>();
  for (const line of list) {
    const glob = line.replace(/^!/, '');
    if (!/^[\w./-]+\/[\w.-]*\*?[\w.-]*$/.test(glob)) {
      throw new Error(`This test has no rule for the glob ${line}`);
    }
    const name = new RegExp(
      `^${basename(glob).replaceAll('.', '\\.').replaceAll('*', '.*')}$`
    );
    for (const entry of readdirSync(join(workspace, dirname(glob)))) {
      if (!name.test(entry)) continue;
      const path = join(dirname(glob), entry);
      if (glob === line) taken.add(path);
      else taken.delete(path);
    }
  }
  return [...taken];
}

/** Save and restore as `actions/cache` does, into a fresh checkout. */
function roundTrip(list: string[]) {
  const manifest = join(root, 'manifest.txt');
  writeFileSync(manifest, matched(list).join('\n'));
  const archive = join(root, 'cache.tar');
  execFileSync('tar', ['-cf', archive, '-P', '-C', workspace, '-T', manifest]);

  const fresh = mkdtempSync(join(root, 'fresh-'));
  execFileSync('tar', ['-xpf', archive, '-P', '-C', fresh]);
  return fresh;
}

const workflow = (name: string) =>
  readFileSync(
    fileURLToPath(
      new URL(`../../../.github/workflows/${name}`, import.meta.url)
    ),
    'utf8'
  );
interface Step {
  name?: string;
  run?: string;
}
const { steps } = (
  parse(workflow('duxt-build.yml')) as {
    jobs: { inventory: { steps: Step[] } };
  }
).jobs.inventory;
const aside = 'Keep parsed rows apart from the downloads';

/** The workflow's own step, run in a checkout. */
function setRowsAside(directory: string) {
  const { run } = steps.find(({ name }) => name === aside)!;
  execFileSync(
    'bash',
    ['--noprofile', '--norc', '-eo', 'pipefail', '-c', run!],
    {
      cwd: directory,
      env: { ...process.env, SITE: site, RUNNER_TEMP: root }
    }
  );
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-sources-archive-'));
  workspace = join(root, 'workspace');
  for (const [file, mode] of Object.entries(downloads)) write(file, mode);
  for (const file of rows) write(file);
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('the archive of downloaded sources', () => {
  it('holds every download as it was, and no parsed row', () => {
    const restored = roundTrip(duxtSourcesCachePaths(content).paths);

    expect(files(restored)).toEqual(downloaded);
  });

  it('held the rows under the list of an older layer, which the workflow sets aside', () => {
    const before = roundTrip(listedBefore);
    expect(Object.keys(files(before))).toEqual(expect.arrayContaining(rows));

    // An archive saved like that reaches a job: gone before the parse.
    setRowsAside(before);
    expect(files(before)).toEqual(downloaded);

    // A job with that layer parses and saves: gone before the action packs.
    setRowsAside(workspace);
    expect(files(roundTrip(listedBefore))).toEqual(downloaded);
  });

  it.each(['**', '?', '[ab]', '*/*'])('is not guessed for %s', (glob) => {
    expect(() => roundTrip([`${content}/${glob}`])).toThrow('no rule for');
  });

  it('has nothing to set aside in a job without rows', () => {
    for (const file of rows) rmSync(join(workspace, content, file));
    setRowsAside(workspace);

    expect(files(workspace)).toEqual(downloaded);
  });
});

it('sets rows aside between the restore and the parse, and last in the job', () => {
  const at = (found: (step: Step) => boolean) => steps.findIndex(found);
  const [first, ...rest] = steps.flatMap(({ name }, index) =>
    name === aside ? [index] : []
  );

  expect(first).toBeGreaterThan(
    at(({ name }) => name === 'Cache downloaded sources')
  );
  expect(first).toBeLessThan(
    at(({ run }) => Boolean(run?.includes('duxt prerender inventory')))
  );
  // The cache action saves after the last step.
  expect(rest).toEqual([steps.length - 1]);
});

it('lets CI fall back to the downloads of the current format', () => {
  const { key } = duxtSourcesCacheKey([
    { repo: 'acme/docs', path: 'docs', refs: [{ branch: 'main' }] }
  ]);
  const prefixes = [
    ...workflow('ci.yml').matchAll(/restore-keys: (duxt-content-\S+)/g)
  ].map(([, prefix]) => prefix);

  expect(prefixes).toHaveLength(2);
  for (const prefix of prefixes) expect(key.startsWith(prefix!)).toBe(true);
});
