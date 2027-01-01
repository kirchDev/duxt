import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Nuxt } from '@nuxt/schema';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { splitBuildId } from '../build/prerender/inputs';

const started = vi.hoisted(() => [] as { args: unknown; cwd: unknown }[]);
vi.mock('node:child_process', async (original) => {
  const actual = await original<typeof import('node:child_process')>();
  return {
    ...actual,
    execFileSync: (...call: Parameters<typeof actual.execFileSync>) => {
      const options = call[2] as { cwd?: unknown } | undefined;
      started.push({ args: call[1], cwd: options?.cwd });
      return actual.execFileSync(...call);
    }
  };
});

let root: string;
let first: string;
let second: string;

function commit(checkout: string) {
  execFileSync(
    'git',
    [
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.org',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-q',
      '--allow-empty',
      '-m',
      `docs: change ${++commits}`
    ],
    { cwd: checkout }
  );
}
let commits = 0;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-build-id-'));
  // Where Content keeps them, and where no file counts as the site's own.
  [first, second] = ['first', 'second'].map((name) => {
    const checkout = join(root, '.data/content', name);
    mkdirSync(checkout, { recursive: true });
    execFileSync('git', ['init', '-q'], { cwd: checkout });
    commit(checkout);
    return checkout;
  }) as [string, string];
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const DUMP = {
  docs: ['CREATE docs -- structure', 'INSERT one', 'INSERT two'],
  docs_de: ['CREATE docs_de -- structure', 'INSERT eins']
};

type Shared = NonNullable<Parameters<typeof splitBuildId>[3]>;

function id(
  dump: Record<string, string[]> = DUMP,
  shared?: Pick<Shared, 'dump' | 'content'>
) {
  const collection = (name: string, cwd: string) => ({
    name,
    source: [{ cwd, repository: 'https://example.org/docs' }]
  });
  const manifest = {
    dump,
    collections: [
      collection('docs', first),
      collection('docs_de', first),
      collection('docs_fr', first),
      collection('blog', second)
    ]
  };
  const nuxt = {
    options: {
      rootDir: root,
      workspaceDir: root,
      app: {},
      runtimeConfig: { app: {} },
      _layers: [],
      build: {
        templates: [{ filename: 'content/manifest.ts', options: { manifest } }]
      }
    }
  } as unknown as Nuxt;
  return splitBuildId(
    nuxt,
    'static',
    [],
    shared && {
      ...shared,
      ignoreWorkspaceFile: () => false,
      remoteIdentity: () => undefined
    }
  );
}

it('asks Git for the revision of a checkout once, and follows each of them', () => {
  started.length = 0;
  const before = id();
  expect(
    started.flatMap(({ args, cwd }) =>
      String(args) === 'rev-parse,HEAD' ? [cwd] : []
    )
  ).toEqual([first, second]);

  commit(second);
  const after = id();
  expect(after).not.toBe(before);
  commit(first);
  expect([before, after]).not.toContain(id());
});

const [structure, one, two] = DUMP.docs as [string, string, string];
const CHANGES: Record<string, Record<string, string[]>> = {
  'a changed row': { ...DUMP, docs: [structure, one, 'INSERT 2'] },
  'a missing row': { ...DUMP, docs: [structure, one] },
  'an empty row': { ...DUMP, docs: [structure, one, two, ''] },
  'another order': { ...DUMP, docs: [structure, two, one] },
  'two rows in one': { ...DUMP, docs: [structure, one + two] },
  'another end of a row': {
    ...DUMP,
    docs: [structure, one + two.slice(0, 1), two.slice(1)]
  },
  'half a surrogate pair': { ...DUMP, docs: [structure, one, `${two}\ud83d`] },
  'half of another pair': { ...DUMP, docs: [structure, one, `${two}\ud83e`] },
  'a row in the next collection': {
    docs: [structure, one],
    docs_de: [two, ...DUMP.docs_de]
  },
  'a renamed collection': { docs: DUMP.docs, docs_fr: DUMP.docs_de },
  'an empty collection': { ...DUMP, docs_fr: [] }
};

it.each(Object.entries(CHANGES))(
  'gives the content another id for %s',
  (_name, dump) => {
    expect(id(dump)).not.toBe(id());
    // The id pages are reused by, for a site that names their shared rows.
    const shared = (dump: Record<string, string[]>) =>
      id(DUMP, { dump, content: [] });
    expect(shared(dump)).not.toBe(shared(DUMP));
  }
);

it('tells all of these changes apart', () => {
  const dumps = [DUMP, ...Object.values(CHANGES)];
  expect(new Set(dumps.map((dump) => id(dump))).size).toBe(dumps.length);
});

it('takes the whole dump where a site names no shared rows', () => {
  const content = ['/guide', 'text'];
  const named = { dump: { docs: [structure] }, content };
  const changed = CHANGES['a changed row'];

  expect(id(changed, named)).toBe(id(DUMP, named));
  expect(id(changed, { content })).not.toBe(id(DUMP, { content }));
  expect(id(DUMP, { ...named, content: ['/guide', 'other'] })).not.toBe(
    id(DUMP, named)
  );
});
