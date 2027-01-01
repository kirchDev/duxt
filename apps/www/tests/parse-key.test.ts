import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { counts, parseInputs, roots } from '../scripts/parse-key.ts';

const repository = fileURLToPath(new URL('../../..', import.meta.url));
const git = (...args: string[]) =>
  execFileSync('git', args, {
    cwd: repository,
    encoding: 'utf8',
    maxBuffer: Number.POSITIVE_INFINITY
  });
const source = (path: string) => readFileSync(join(repository, path), 'utf8');

describe('what the parsed pages depend on', () => {
  const tree = git('ls-tree', '-r', '-z', 'HEAD', '--', ...roots);
  const inputs = (listing = tree, read = source) =>
    parseInputs(listing, read).join('\n');
  /** The tree after a commit that changed one file it really has. */
  const edited = (path: string) => {
    const at = tree.indexOf(`\t${path}\0`);
    expect(at, `${path} is gone, name another file`).toBeGreaterThan(40);
    return `${tree.slice(0, at - 40)}${'0'.repeat(40)}${tree.slice(at)}`;
  };

  it.each([
    ['a parse hook', 'packages/duxt/modules/git-meta.ts'],
    [
      'what a parse hook imports',
      'packages/duxt/build/git/git-contributors.ts'
    ],
    ['a Markdown plugin', 'packages/duxt-wiki/remark-wikilinks.ts'],
    ['the Shiki setup', 'packages/duxt/build/prerender/highlight.config.ts'],
    ['how the collections are made', 'packages/duxt/build/sources/sources.ts'],
    ['a layer’s configuration', 'packages/duxt/nuxt.config.ts'],
    ['the site’s configuration', 'apps/www/nuxt.config.ts'],
    ['the site’s sources', 'apps/www/app/site-sources.ts'],
    ['a module of the site', 'apps/www/modules/offline-editions.ts'],
    ['a script a module imports', 'apps/www/scripts/offline-editions.ts'],
    [
      'a translation the build reads',
      'packages/duxt/i18n/locales/de/duxt/comparison.json'
    ],
    ['the installed packages', 'pnpm-lock.yaml'],
    ['how pnpm links them', 'pnpm-workspace.yaml'],
    ['the Node version', '.nvmrc']
  ])('parses every page again after a change to %s', (_, path) => {
    expect(inputs(edited(path))).not.toBe(inputs());
  });

  it('parses every page again after a change to a patch', () => {
    const patch = /\t(patches\/[^\0]+)\0/.exec(tree)?.[1];
    expect(inputs(edited(patch!))).not.toBe(inputs());
  });

  it.each([
    ['a component', 'packages/duxt/app/components/DuxtFooter.vue'],
    ['a layout', 'packages/duxt/app/layouts/docs.vue'],
    ['a translation', 'packages/duxt/i18n/locales/de/duxt/footer.json'],
    ['a test', 'packages/duxt/tests/git-meta.test.ts'],
    ['a changelog', 'packages/duxt-api-reference/CHANGELOG.md'],
    ['a check of the built site', 'apps/www/scripts/check-links.ts'],
    ['the links that check knows', 'apps/www/link-baseline.jsonl']
  ])('keeps the rows after a change to %s', (_, path) => {
    expect(inputs(edited(path))).toBe(inputs());
  });

  it('parses every page again after a file nobody has named is added', () => {
    const added = `100644 blob ${'0'.repeat(40)}\tpackages/duxt/new/thing.ts\0`;
    expect(inputs(tree + added)).not.toBe(inputs());
  });

  it('tells a release of a package from another change to its manifest', () => {
    const changed = (change: object) => (path: string) =>
      path === 'packages/duxt/package.json'
        ? JSON.stringify({ ...JSON.parse(source(path)), ...change })
        : source(path);
    expect(inputs(tree, changed({ version: '99.0.0' }))).toBe(inputs());
    expect(inputs(tree, changed({ exports: {} }))).not.toBe(inputs());
  });

  it('refuses a tree without a file that counts', () => {
    for (const nothing of ['', `100644 blob ${'0'.repeat(40)}\tREADME.md\0`])
      expect(() => parseInputs(nothing, source)).toThrow('No file');
  });
});

describe('the files left out of the key', () => {
  // Only what Git tracks. The suite of another package puts sites into its
  // folder while this one runs, and they are gone before they can be read.
  const files = new Set(
    git('ls-files', '-z', '--', 'apps/www', 'packages', 'scripts')
      .split('\0')
      .filter((path) => path && existsSync(join(repository, path)))
  );
  const isCode = (path: string) => /\.(ts|mts|js|mjs)$/.test(path);
  const isTest = (path: string) => /(^|\/)tests\//.test(path);

  /** Every file that a text names by a path, an import among them. */
  const named = (from: string) =>
    [
      ...source(from).matchAll(
        /['"`]((?:\.{1,2}|@duxt|@kirchdev\/[\w-]+)\/[^'"`\n$]+)['"`]/g
      )
    ].flatMap(([, name]) => {
      let path = join(dirname(from), name!);
      if (name!.startsWith('@duxt/')) path = `packages/duxt/${name!.slice(6)}`;
      if (name!.startsWith('@kirchdev/')) {
        try {
          const { resolve } = createRequire(join(repository, from));
          path = relative(repository, resolve(name!));
        } catch {
          return [];
        }
      }
      const found = ['', '.ts', '.mts', '.js', '.mjs', '/index.ts']
        .map((ending) => path + ending)
        .find((candidate) => files.has(candidate));
      return found ? [found] : [];
    });

  /** What runs before the pages are parsed: configurations and modules. */
  const before = new Set(
    [...files].filter(
      (path) =>
        /\/((nuxt|content|mdc|app)\.config|duxt\.build|[\w-]*module)\.ts$|^(packages\/[^/]+|apps\/www)\/modules\/.+\.ts$/.test(
          path
        ) && !isTest(path)
    )
  );
  // A set hands out what is added to it meanwhile, too.
  for (const path of before)
    if (isCode(path)) for (const next of named(path)) before.add(next);

  it('finds the code that runs before the parse', () => {
    for (const path of [
      'packages/duxt/modules/git-meta.ts',
      'packages/duxt/build/git/git-contributors.ts',
      'packages/duxt-wiki/wikilinks.ts',
      'packages/duxt/i18n/locales/de/duxt/comparison.json',
      'apps/www/app/site-sources.ts',
      'apps/www/scripts/worker-build-id.ts',
      'scripts/git-dir-guard.ts'
    ])
      expect([...before]).toContain(path);
  });

  it('holds nothing that runs before the parse', () => {
    const inRoots = (path: string) =>
      roots.some((root) => path === root || path.startsWith(`${root}/`));
    expect(
      [...before].filter((path) => !inRoots(path) || !counts(path)),
      'Name these in `roots` or `imported` of scripts/parse-key.ts'
    ).toEqual([]);
  });

  it('holds nothing that hooks into the parse', () => {
    const hooks =
      /content:file:(?:before|after)Parse|mdc:configSources|(?:remark|rehype)Plugins|build\.transformers/;
    const found = [...files].filter(
      (path) =>
        (isCode(path) || path.endsWith('.vue')) &&
        !isTest(path) &&
        path !== 'apps/www/scripts/parse-key.ts' &&
        hooks.test(source(path))
    );
    expect(found).toContain('packages/duxt/modules/git-meta.ts');
    expect(found.filter((path) => !counts(path))).toEqual([]);
  });

  it('knows every place that reads the version of a package', () => {
    const readsVersion = (text: string) =>
      /package\.json['"`]/.test(text) &&
      /(?<!process)\.version\b|\bversion\b[^}]*\} from/.test(text);
    expect(
      [...before]
        .filter((path) => isCode(path) && readsVersion(source(path)))
        .sort(),
      'A release keeps the rows. If a page shows the version, it has to count'
    ).toEqual([
      // The release an offline build stands for. No deploy is one.
      'apps/www/app/site-sources.ts',
      // The badge in the header.
      'apps/www/nuxt.config.ts',
      // The format of a receipt, not a package.
      'packages/duxt/build/config/duxt-app-config.ts',
      // The layer's name and version for the page's footer.
      'packages/duxt/modules/config.ts'
    ]);
  });
});

describe('the step that records the key', () => {
  const step = (
    parse(source('.github/workflows/duxt-build.yml')) as {
      jobs: { inventory: { steps: { id?: string; run?: string }[] } };
    }
  ).jobs.inventory.steps.find(({ id }) => id === 'source')!;
  let root: string;
  const run = (env: Record<string, string>) => {
    const output = join(root, 'output');
    rmSync(output, { force: true });
    const { status, stdout } = spawnSync(
      'bash',
      ['--noprofile', '--norc', '-eo', 'pipefail', '-c', step.run!],
      {
        cwd: join(root, 'repository'),
        encoding: 'utf8',
        env: {
          ...process.env,
          SITE: 'apps/www',
          GITHUB_OUTPUT: output,
          ...env
        }
      }
    );
    const written = existsSync(output) ? readFileSync(output, 'utf8') : '';
    return {
      status,
      stdout,
      key: /^parse-key=(.*)$/m.exec(written)?.[1]
    };
  };
  const inRepository = (command: string) =>
    execFileSync('bash', ['-eo', 'pipefail', '-c', command], {
      cwd: join(root, 'repository'),
      encoding: 'utf8'
    }).trim();
  const hash = (command: string) =>
    inRepository(`${command} | sha256sum | cut -d' ' -f1`);
  const commit = () =>
    inRepository(
      'git add -A && git -c user.name=Fixture -c user.email=fixture@example.org commit -q --no-gpg-sign --no-verify -m Site'
    );
  const script = (code: string) => {
    const file = join(root, 'repository/apps/www/scripts/parse-key.ts');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, code);
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'parse-key-'));
    mkdirSync(join(root, 'repository/apps/www'), { recursive: true });
    for (const file of ['pnpm-lock.yaml', 'apps/www/package.json'])
      writeFileSync(join(root, 'repository', file), '{}');
    inRepository('git init -q');
    commit();
  });
  afterEach(() => rmSync(root, { force: true, recursive: true }));

  it('covers the whole site and every package for any other site', () => {
    script('console.log("fewer");');
    expect(run({ DUXT_WWW: 'false' })).toMatchObject({
      status: 0,
      key: hash('git ls-tree HEAD -- packages patches pnpm-lock.yaml apps/www')
    });
  });

  it('covers what the script names for this site', () => {
    script('console.log("fewer");');
    expect(run({ DUXT_WWW: 'true' })).toMatchObject({
      status: 0,
      key: hash('echo fewer')
    });
  });

  it.each([
    ['is missing', undefined],
    ['fails', 'console.log("half of it"); process.exit(1);'],
    ['names nothing', 'export const unused = 1;']
  ])('covers the whole repository when the script %s', (_, code) => {
    if (code) script(code);
    const keys = new Set<string | undefined>();
    // Neither in the site nor in a package, but the build reads the first three.
    const files = [
      'scripts/git-dir-guard.ts',
      'pnpm-workspace.yaml',
      '.nvmrc',
      'README.md'
    ];
    for (const file of files) {
      mkdirSync(join(root, 'repository', dirname(file)), { recursive: true });
      writeFileSync(join(root, 'repository', file), 'changed');
      commit();
      const { status, stdout, key } = run({ DUXT_WWW: 'true' });
      expect(status).toBe(0);
      expect(stdout).toContain('::warning::parse-key.ts named no files.');
      expect(key).toBe(hash("git rev-parse 'HEAD^{tree}'"));
      keys.add(key);
    }
    expect(keys.size).toBe(files.length);
  });

  it('stops without a key when git cannot list the files', () => {
    const bin = join(root, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'git'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    const { status, key } = run({
      DUXT_WWW: 'false',
      PATH: `${bin}:${process.env.PATH}`
    });
    expect(status).not.toBe(0);
    expect(key).toBeUndefined();
  });
});
