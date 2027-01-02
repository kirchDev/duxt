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
import { save, restore, versions } from '../../../scripts/ci-edition-rows.ts';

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

it('compares collection content even when the structure version stays equal', () => {
  const path = join(directory(), 'site');
  const db = new DatabaseSync(path);
  db.exec(
    'CREATE TABLE _content_info(id TEXT, ready INTEGER, version TEXT, structureVersion TEXT)'
  );
  db.exec(
    "INSERT INTO _content_info VALUES('checksum_docs_main',1,'initial','schema')"
  );
  expect(() => versions(path)).toThrow(/Missing/);
  db.exec(
    "INSERT INTO _content_info VALUES('checksum_docs_de_0_1_x',1,'original','schema')"
  );
  const original = versions(path);
  db.exec(
    "UPDATE _content_info SET version='changed' WHERE id='checksum_docs_main'"
  );
  expect(versions(path)).toBe(original);
  db.exec(
    "UPDATE _content_info SET version='changed' WHERE id='checksum_docs_de_0_1_x'"
  );
  expect(versions(path)).not.toBe(original);
  db.exec('UPDATE _content_info SET ready=0');
  db.close();
  expect(() => versions(path)).toThrow(/Missing/);
});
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

it('rejects an unknown database version before publishing any rows', () => {
  const { text, source } = fixture([
    ['__DATABASE_VERSION__', 'v3.6.0', 'v3.6.0', 'a'.repeat(43)],
    old,
    page('docs_0_2_x/0.2.x/.navigation.yml', 'c')
  ]);
  expect(() => save(source, text, origin)).toThrow('No editions to save');
});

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

function archive(...rows: string[][]) {
  const data = rows.map((r) => JSON.stringify(r) + '\n').join('');
  return (
    data +
    JSON.stringify({
      source: origin,
      rows: rows.length,
      sha256: createHash('sha256').update(data).digest('hex')
    })
  );
}

for (const tag of ['img', 'ProseImg', 'prose-img']) {
  it(`reparses ${tag} with or without a matching asset at the remote tag`, async () => {
    for (const url of ['../_assets/a.svg', '/_duxt/media/abc/_assets/a.svg']) {
      const file = page('docs_0_1_x/0.1.x/media.md', 'z');
      file[2] = JSON.stringify({
        id: file[0],
        body: { value: [['p', {}, [tag, { src: url }]]] }
      });
      const { source, text, dest } = fixture([version, old, file]);
      expect(save(source, text, origin)).toBe(1);
      writeFileSync(text, archive(version, old, file));
      await expect(restore(dest, text, origin)).rejects.toThrow(/historical/);
      expect(existsSync(dest)).toBe(false);
    }
  });
}

it('allows prose about duxtHistory and skips actual history metadata', async () => {
  const literal = page('docs_0_1_x/0.1.x/literal.md', 'c');
  literal[2] = JSON.stringify({
    id: literal[0],
    rawbody: 'What is duxtHistory?'
  });
  const metadata = page('docs_0_1_x/0.1.x/history.md', 'd');
  metadata[2] = JSON.stringify({
    id: metadata[0],
    __metadata: { duxtHistory: {} }
  });
  const { source, text, dest } = fixture([version, literal, metadata]);
  expect(save(source, text, origin)).toBe(1);
  expect(readFileSync(text, 'utf8')).toContain('literal.md');
  writeFileSync(text, archive(version, metadata));
  await expect(restore(dest, text, origin)).rejects.toThrow(/historical/);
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
    archive(version, page('custom/0.1.x/1.md')),
    archive(version, [
      old[0]!,
      old[1]!,
      JSON.stringify({ id: 'other' }),
      old[3]!
    ]),
    archive(version, [old[0]!, 'bad', old[2]!, old[3]!]),
    good.replace('1'.repeat(32), 'not-a-key'),
    lines[1] + '\n' + good
  ]) {
    writeFileSync(text, bad);
    await expect(restore(dest, text, origin)).rejects.toThrow();
    expect(existsSync(dest)).toBe(false);
    expect(readdirSync(root).sort()).toEqual(['rows', 'source']);
  }
  // Even an internally consistent archive without the DB version is unusable.
  writeFileSync(text, archive(old, page('docs_0_2_x/0.2.x/2.md', 'y')));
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
  const select = (runs: object[], head = git('rev-parse', 'HEAD')) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `const {select}=await import(process.argv[1])
          const artifacts = r => r.missing ? [] : [{
            name: 'ci-editions-'+r.id+'-'+(r.attempt ?? r.run_attempt)+'-'+r.head_sha,
            expired:false, digest:'sha256:'+'1'.repeat(64),
            workflow_run:{id:r.id,head_sha:r.head_sha,head_repository_id:5,repository_id:5},
            ...r.artifact
          }]
          console.log(JSON.stringify(select(JSON.parse(process.argv[2]),5,process.argv[3],artifacts)?.id || null))`,
          script,
          JSON.stringify(runs),
          head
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
    { missing: true },
    { run_attempt: 2, attempt: 1 },
    { artifact: { expired: true } },
    { artifact: { digest: null } },
    {
      artifact: {
        workflow_run: {
          id: 100,
          head_sha: push,
          head_repository_id: 4,
          repository_id: 5
        }
      }
    },
    { event: 'pull_request' },
    { status: 'queued' },
    { conclusion: 'failure' },
    { path: '.github/workflows/release.yml' }
  ].map((fields, i) => ({ ...run, ...fields, id: i + 1 }));
  expect(select(wrong)).toBeNull();
  expect(select([...wrong, run])).toBe(100);
  git('update-ref', 'refs/remotes/origin/dev', release);
  expect(select([{ ...run, head_sha: release }], push)).toBeNull();
  expect(select([{ ...run, head_sha: release }])).toBe(100);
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
