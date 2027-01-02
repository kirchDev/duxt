import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it } from 'vitest';
import { save, restore } from '../../../scripts/ci-edition-rows.ts';

const temporary: string[] = [];
function directory() {
  const root = mkdtempSync(join(tmpdir(), 'ci-editions-'));
  temporary.push(root);
  return root;
}
afterEach(() => {
  for (const dir of temporary.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

const version = ['__DATABASE_VERSION__', 'v3.5.0', 'v3.5.0', 'a'.repeat(43)];
const page = (id: string, key = 'b') => [
  id,
  '1'.repeat(32),
  JSON.stringify({ id, title: 'An edition' }),
  key.repeat(43)
];
const old = page('docs_de_0_1_x/0.1.x/1.start.md');
const origin = '100-1-' + 'a'.repeat(40);

function fixture(rows: string[][]) {
  const root = directory();
  const db = new DatabaseSync(join(root, 'source'));
  db.exec(
    'CREATE TABLE _development_cache (id TEXT PRIMARY KEY, "checksum" VARCHAR, "value" VARCHAR, "__hash__" TEXT UNIQUE)'
  );
  for (const row of rows)
    db.prepare('INSERT INTO _development_cache VALUES (?,?,?,?)').run(...row);
  db.close();
  return {
    root,
    text: join(root, 'rows'),
    source: join(root, 'source'),
    dest: join(root, 'dest')
  };
}

it('round trips original checksums but no checkout, live or additional collections', async () => {
  const rows = [version, old, page('docs_0_2_x/0.2.x/.navigation.yml', 'c')];
  const { text, source, dest } = fixture([
    ...rows,
    page('docs_checkout/checkout/1.md', 'd'),
    page('docs_main/main/a.md', 'e'),
    page('local_0_1_x/0.1.x/a.md', 'f'),
    page('docs_0_1_x/0.2.x/a.md', 'g')
  ]);
  expect(save(source, text, origin)).toBe(2);
  expect(readFileSync(text, 'utf8')).not.toMatch(
    /checkout|docs_main|local_|0\.2\.x\/a/
  );
  expect(await restore(dest, text, origin)).toBe(2);
  const db = new DatabaseSync(dest, { readOnly: true });
  const stored = db
    .prepare('SELECT * FROM _development_cache')
    .all()
    .map((row) => Object.values(row));
  db.close();
  expect(stored).toHaveLength(3);
  expect(stored).toEqual(expect.arrayContaining(rows));
  await expect(restore(dest, text, origin)).rejects.toThrow(/EEXIST/);
});

it('leaves no database or staging directory on any incomplete or incompatible restore', async () => {
  const { root, source, text, dest } = fixture([version, old]);
  save(source, text, origin);
  const good = readFileSync(text, 'utf8');
  await expect(restore(dest, text, '101-2-' + 'b'.repeat(40))).rejects.toThrow(
    /Wrong edition/
  );
  const lines = good.trimEnd().split('\n');
  for (const bad of [
    '',
    good.slice(0, 40),
    lines.slice(0, -1).join('\n'),
    good + '[]\n',
    good.replace('edition', 'version'),
    good.replace('docs_de_0_1_x/', 'local/'),
    good.replace('v3.5.0', 'v4.0.0'),
    good.replace('An edition', 'duxtHistory'),
    good.replace('1'.repeat(32), 'not-a-key'),
    lines[1] + '\n' + good
  ]) {
    writeFileSync(text, bad);
    await expect(restore(dest, text, origin)).rejects.toThrow();
    expect(existsSync(dest)).toBe(false);
    expect(readdirSync(root).sort()).toEqual(['rows', 'source']);
  }
  // Even an internally consistent archive without the DB version is unusable.
  const line = JSON.stringify(old) + '\n';
  writeFileSync(
    text,
    line +
      JSON.stringify({
        source: origin,
        rows: 1,
        sha256: createHash('sha256').update(line).digest('hex')
      })
  );
  await expect(restore(dest, text, origin)).rejects.toThrow(/Incomplete/);
  expect(existsSync(dest)).toBe(false);
});

it('selects only successful pushes on both dev and the checked-out history', () => {
  const cwd = directory();
  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'dev');
  git('config', 'user.name', 'Local');
  git('config', 'user.email', 'ci@example.org');
  const commit = () => {
    git('add', '--all');
    git('-c', 'commit.gpgsign=false', 'commit', '-qm', 'fixture');
    return git('rev-parse', 'HEAD');
  };
  mkdirSync(join(cwd, 'docs'));
  mkdirSync(join(cwd, 'packages/duxt'), { recursive: true });
  const manifest = join(cwd, 'packages/duxt/package.json');
  writeFileSync(manifest, '{"version":"1.0.1"}');
  const push = commit();
  git('update-ref', 'refs/remotes/origin/dev', push);
  writeFileSync(manifest, '{"version":"1.0.2"}');
  writeFileSync(join(cwd, 'docs/a.md'), 'New prose');
  const release = commit();
  const script = fileURLToPath(
    new URL('../../../scripts/ci-editions.ts', import.meta.url)
  );
  const run = {
    id: 100,
    run_attempt: 1,
    event: 'push',
    path: '.github/workflows/ci.yml',
    head_sha: push,
    head_branch: 'dev',
    status: 'completed',
    conclusion: 'success',
    repository: { id: 5 },
    head_repository: { id: 5 }
  };
  const select = (runs: object[]) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          'const {select}=await import(process.argv[1]);console.log(JSON.stringify(select(JSON.parse(process.argv[2]),5,process.argv[3])?.id || null))',
          script,
          JSON.stringify(runs),
          git('rev-parse', 'HEAD')
        ],
        { cwd, encoding: 'utf8' }
      )
    );
  const wrong = [
    { head_sha: release },
    { head_branch: 'main' },
    { repository: { id: 6 } },
    { head_repository: { id: 6 } },
    { run_attempt: 0 },
    { event: 'pull_request' },
    { status: 'queued' },
    { conclusion: 'failure' },
    { path: '.github/workflows/release.yml' }
  ].map((fields, i) => ({ ...run, ...fields, id: i + 1 }));
  expect(select(wrong)).toBeNull();
  expect(select([...wrong, run])).toBe(100);
  symlinkSync('a.md', join(cwd, 'docs/b.md'));
  commit();
  expect(select([run])).toBeNull();
  rmSync(join(cwd, 'docs/b.md'));
  writeFileSync(manifest, '{"version":"1.0.2","dependencies":{"new":"1"}}');
  commit();
  expect(select([run])).toBeNull();
  writeFileSync(manifest, '{"version":"1.0.2"}');
  writeFileSync(join(cwd, 'transform.ts'), 'export default 1');
  commit();
  expect(select([run])).toBeNull();
});
