import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  duxtSourcesCacheKey,
  duxtSourcesCachePaths,
  runDuxtSourcesCacheCli
} from '../build/sources/sources-cache';

/**
 * What the cache action makes of the list: it hands every path that exists to
 * tar, which takes a directory with everything below it.
 */
const site = 'apps/www';
const content = `${site}/.data/content`;
const listed = duxtSourcesCacheKey([
  {
    repo: 'acme/docs',
    path: 'docs',
    refs: [{ tag: 'v1.0.0' }, { tag: 'docs@v2.0.0' }]
  }
]);
const { paths } = duxtSourcesCachePaths(content, listed.entries);

const downloads = {
  'github.com-acme-docs-tag-v1.0.0/docs/guide.md': 0o644,
  'github.com-acme-docs-tag-v1.0.0/.content.cache.json': 0o644,
  // Git writes its objects read-only.
  'github.com-acme-docs-tag-v1.0.0/.git/objects/pack/pack-1.pack': 0o444,
  // A repository may publish a file of this name.
  'github.com-acme-docs-tag-v1.0.0/fixtures/contents.sqlite': 0o644,
  'github.com-acme-docs-main/docs/première page.md': 0o644
};
/** What else lies there: Content's rows, and folders the list does not name. */
const others = [
  ...['contents.sqlite', 'contents.sqlite.prerender'].flatMap((file) =>
    ['', '-journal', '-wal', '-shm'].map((suffix) => file + suffix)
  ),
  'github.com-acme-docs-tag-v1.0.0-rc.1/docs/guide.md',
  'github.com-acme-docs-maintenance-main/docs/guide.md',
  'github.com-acme-handbook-main/docs/guide.md',
  '.marker'
];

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

/** Save and restore as `actions/cache` does, into a fresh checkout. */
function roundTrip(list: string[]) {
  // The action reads a line as a pattern. Only these signs stand for themselves.
  for (const path of list) expect(path).toMatch(/^[\w./-]+$/);

  const manifest = join(root, 'manifest.txt');
  const found = list.filter((path) => existsSync(join(workspace, path)));
  writeFileSync(manifest, found.join('\n'));
  const archive = join(root, 'cache.tar');
  execFileSync('tar', ['-cf', archive, '-P', '-C', workspace, '-T', manifest]);

  const fresh = mkdtempSync(join(root, 'fresh-'));
  execFileSync('tar', ['-xpf', archive, '-P', '-C', fresh]);
  return fresh;
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-sources-archive-'));
  workspace = join(root, 'workspace');
  for (const [file, mode] of Object.entries(downloads)) write(file, mode);
  for (const file of others) write(file);
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

it('holds the folders of the listed sources as they were, and nothing else', () => {
  // A tag that is not there yet is no reason to leave the others out.
  expect(paths).toHaveLength(3);
  expect(files(roundTrip(paths))).toEqual(downloaded);
});

const workflows = fileURLToPath(
  new URL('../../../.github/workflows/', import.meta.url)
);
const workflow = (name: string) => readFileSync(join(workflows, name), 'utf8');

describe('the build workflow', () => {
  interface Step {
    name?: string;
    if?: string;
    env?: Record<string, string>;
    run?: string;
  }
  const { steps } = (
    parse(workflow('duxt-build.yml')) as {
      jobs: { inventory: { steps: Step[] } };
    }
  ).jobs.inventory;
  const step = (name: string) => steps.find((step) => step.name === name)!;
  const explain = step('Say why downloaded sources are not cached');

  /** A step's condition, as far as the ones below use the language. */
  const holds = (condition: string, values: Record<string, string>) =>
    condition.split(' && ').every((part) =>
      part
        .replace(/^\((.*)\)$/, '$1')
        .split(' || ')
        .some((term) => {
          const [, not, text, start] =
            /^(!?)startsWith\((\S+), '(.+)'\)$/.exec(term) ?? [];
          if (text) return (values[text] ?? '').startsWith(start!) !== !!not;
          const [, name, value] = /^(\S+) == '?(\w+)'?$/.exec(term) ?? [];
          if (!name) throw new Error(`This test has no rule for ${term}`);
          return (values[name] ?? '') === value;
        })
    );

  /** What the workflow does with a command's `$GITHUB_OUTPUT`. */
  function run(printed: string, isPrivate = false) {
    const outputs = Object.fromEntries(
      [...printed.matchAll(/^(\w+)(?:=(.*)|<<(\w+)\n([\s\S]*?)^\3$)/gm)].map(
        ([, name, line, , lines]) => [name, line ?? lines!.trimEnd()]
      )
    ) as Record<string, string>;
    const values = Object.fromEntries(
      Object.entries(outputs).map(([name, value]) => [
        `steps.sources.outputs.${name}`,
        value
      ])
    );
    values['github.event.repository.private'] = String(isPrivate);

    const others = step('Check whether site caches can cross runs').if!;
    values['steps.public.outputs.cacheable'] = String(holds(others, values));
    const downloads = holds(step('Cache downloaded sources').if!, values);
    values['steps.downloads.conclusion'] = downloads ? 'success' : 'skipped';
    return {
      outputs,
      others: values['steps.public.outputs.cacheable'] === 'true',
      downloads,
      explains: holds(explain.if!, values)
    };
  }

  const print = (data: Parameters<typeof runDuxtSourcesCacheCli>[1]) =>
    runDuxtSourcesCacheCli(['--github'], data).output;
  const verified = { ...listed, verified: true, path: content, paths };
  const declined = (repo?: string) =>
    print(duxtSourcesCacheKey([{ repo, path: 'docs' }]));
  /** As 0.32.1 prints it. */
  const older = [
    'cacheable=true',
    `path=${content}`,
    'key=duxt-content-v1-0123',
    'paths<<__DUXT_CACHE__',
    content,
    `!${content}/contents.sqlite`,
    '__DUXT_CACHE__'
  ].join('\n');

  it('keeps what the installed layer has verified', () => {
    const { outputs, ...does } = run(print(verified));

    expect(does).toEqual({ others: true, downloads: true, explains: false });
    expect(outputs.paths!.split('\n')).toEqual(paths);
    // A caller from before reads these and nothing else.
    expect(outputs).toMatchObject({ cacheable: 'true', key: listed.key });
  });

  it.each([
    ['of a layer that has not asked', older, true],
    [
      'whose folders are in doubt',
      print({ ...verified, cacheable: false, paths: [], reason: 'in doubt' }),
      true
    ],
    ['that are not public', declined('git@github.com:acme/docs.git'), false]
  ])('leaves out the downloads %s, and says so', (_, printed, others) => {
    const { outputs: _outputs, ...does } = run(printed);

    expect(does).toEqual({ others, downloads: false, explains: true });
  });

  it('says nothing where there is nothing to keep', () => {
    const nothing = { downloads: false, explains: false };

    expect(run(declined())).toMatchObject({ others: true, ...nothing });
    for (const printed of [print(verified), older]) {
      expect(run(printed, true)).toMatchObject({ others: false, ...nothing });
    }
  });

  it('names the reason of the layer, or the update that gives one', () => {
    expect(explain.env!.REASON).toMatch(
      /^\$\{\{ steps\.sources\.outputs\.reason \|\| 'update @kirchdev\/duxt to /
    );
    const notice = execFileSync('bash', ['-ec', explain.run!], {
      env: { ...process.env, REASON: 'update it' },
      encoding: 'utf8'
    });
    expect(notice).toBe(
      '::notice title=Downloaded sources are not cached::update it\n'
    );
  });
});

it('restores downloads under the whole key in every workflow', () => {
  // A prefix would find what another list saved.
  const restored = readdirSync(workflows).flatMap((name) => [
    ...workflow(name).matchAll(/restore-keys:.*(?:duxt-content|sources).*/g)
  ]);

  expect(restored).toEqual([]);
});
