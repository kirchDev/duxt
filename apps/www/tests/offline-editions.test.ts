import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import wwwOfflineEditions from '../modules/offline-editions.ts';
import {
  OFFLINE_EDITIONS,
  missingOfflineEditions,
  unpackOfflineEditions
} from '../scripts/offline-editions.ts';

// Nobody's own git configuration: a signing key or a hook is not this test's.
const GIT_ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1'
};
const roots: string[] = [];
afterEach(() => {
  vi.unstubAllEnvs();
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

/** A repository with `docs/` tagged twice, the second tag after an edit. */
function repository() {
  const root = mkdtempSync(join(tmpdir(), 'duxt-offline-editions-'));
  roots.push(root);
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args],
      { cwd: root, stdio: 'pipe', env: GIT_ENV }
    );
  const write = (path: string, text: string) => {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), text);
  };

  git('init', '-q');
  write('docs/index.md', '# First\n');
  write('docs/de/index.md', '# Erste\n');
  write('docs/_partials/install.md', 'partial\n');
  write('docs/de/_partials/install.md', 'Baustein\n');
  write('README.md', 'not documentation\n');
  git('add', '.');
  git('commit', '-q', '-m', 'first');
  git('tag', 'v0.5.0');
  write('docs/index.md', '# Second\n');
  git('commit', '-qam', 'second');
  git('tag', '-a', 'duxt@v0.15.0', '-m', 'annotated');
  write('docs/index.md', '# Working tree\n');
  return root;
}

it('unpacks the documentation of each tag, under the version it is served as', () => {
  const root = repository();
  const into = join(root, 'out');

  unpackOfflineEditions({
    repository: root,
    tags: ['duxt@v0.15.0', 'v0.5.0'],
    into
  });

  expect(readFileSync(join(into, 'v0.15.0/docs/index.md'), 'utf8')).toBe(
    '# Second\n'
  );
  expect(readFileSync(join(into, 'v0.5.0/docs/index.md'), 'utf8')).toBe(
    '# First\n'
  );
  expect(readFileSync(join(into, 'v0.5.0/docs/de/index.md'), 'utf8')).toBe(
    '# Erste\n'
  );
  expect(existsSync(join(into, 'v0.5.0/README.md'))).toBe(false);
  // Partials are shared across versions and stay the working tree's.
  expect(existsSync(join(into, 'v0.5.0/docs/_partials'))).toBe(false);
  expect(existsSync(join(into, 'v0.5.0/docs/de/_partials'))).toBe(false);
});

it('replaces what an earlier run left when the tag names another commit', () => {
  const root = repository();
  const into = join(root, 'out');
  const unpack = () =>
    unpackOfflineEditions({ repository: root, tags: ['v0.5.0'], into });

  unpack();
  writeFileSync(join(into, 'v0.5.0/docs/stale.md'), 'left behind\n');
  unpack();
  expect(existsSync(join(into, 'v0.5.0/docs/stale.md'))).toBe(true);

  execFileSync('git', ['tag', '-f', 'v0.5.0', 'HEAD'], {
    cwd: root,
    stdio: 'pipe',
    env: GIT_ENV
  });
  unpack();
  expect(existsSync(join(into, 'v0.5.0/docs/stale.md'))).toBe(false);
  expect(readFileSync(join(into, 'v0.5.0/docs/index.md'), 'utf8')).toBe(
    '# Second\n'
  );
});

it('names the missing tag and the exact ref to give the verifier', () => {
  const root = repository();

  expect(() =>
    unpackOfflineEditions({
      repository: root,
      tags: ['v0.5.0', 'duxt@v9.9.9'],
      into: join(root, 'out')
    })
  ).toThrow(
    /unavailable: the tag duxt@v9\.9\.9 is not in this repository.*--ref refs\/tags\/duxt@v9\.9\.9/s
  );
});

it('names every tag whose edition nothing unpacked', () => {
  const root = repository();
  const into = join(root, 'out');
  const tags = ['duxt@v0.15.0', 'v0.5.0'];

  expect(missingOfflineEditions({ tags, into })).toEqual(tags);
  unpackOfflineEditions({ repository: root, tags: ['v0.5.0'], into });
  expect(missingOfflineEditions({ tags, into })).toEqual(['duxt@v0.15.0']);
});

it('requires both local editions even when the skills use their defaults', () => {
  const root = repository();
  writeFileSync(
    join(root, '.tituskirch-skills.json'),
    JSON.stringify({
      $schema:
        'https://raw.githubusercontent.com/TitusKirch/skills/main/tituskirch-skills.schema.json'
    })
  );
  vi.stubEnv('DUXT_OFFLINE', '1');
  const nuxt = { options: { rootDir: join(root, 'apps/www') } } as Parameters<
    typeof wwwOfflineEditions
  >[1];
  const check = () => wwwOfflineEditions({}, nuxt);
  const into = join(root, OFFLINE_EDITIONS);

  expect(check).toThrow('duxt@v0.15.0, v0.5.0');
  unpackOfflineEditions({ repository: root, tags: ['duxt@v0.15.0'], into });
  expect(check).toThrow('unpacked editions of v0.5.0');
  unpackOfflineEditions({ repository: root, tags: ['v0.5.0'], into });
  expect(check).not.toThrow();
});
