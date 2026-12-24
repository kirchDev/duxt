import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const planner = fileURLToPath(
  new URL('../../scripts/ci-plan.ts', import.meta.url)
);

test('merge group artifact and job evidence', async (t) => {
  const scratch = mkdtempSync(join(tmpdir(), 'duxt-merge-queue-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const repo = join(scratch, 'repo');
  mkdirSync(repo);
  const git = (...args) =>
    execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();

  git('init', '-q', '--initial-branch=dev', '--object-format=sha1');
  git('config', 'user.name', 'Merge queue fixture');
  git('config', 'user.email', 'fixture@example.com');
  git('config', 'commit.gpgsign', 'false');
  git('commit', '-qm', 'Fixture dev base', '--allow-empty');
  const base = git('rev-parse', 'HEAD');

  // Each candidate also changes a check the other one leaves alone.
  function createCandidate(branch, file, heading, check) {
    git('switch', '-qc', branch, base);
    mkdirSync(join(repo, 'docs'));
    writeFileSync(join(repo, 'docs', file), `# ${heading}\n`);
    mkdirSync(join(repo, dirname(check)), { recursive: true });
    writeFileSync(join(repo, check), `// ${heading}\n`);
    git('add', '.');
    git('commit', '-qm', `Add ${file}`);
    return git('rev-parse', 'HEAD');
  }

  const a = createCandidate(
    'candidate-a',
    'a.md',
    'QUEUE-MARKER-A',
    'packages/duxt/scripts/consumer-prerender.ts'
  );
  const b = createCandidate(
    'candidate-b',
    'b.md',
    'QUEUE-MARKER-B',
    'packages/duxt/scripts/static-export-fixture/b.ts'
  );
  git('switch', '-qc', 'group', a);
  git('merge', '-qm', 'Combine A and B', b);
  const head = git('rev-parse', 'HEAD');
  git('merge-base', '--is-ancestor', base, head);

  const select = (candidate) => {
    const plan = JSON.parse(
      execFileSync(process.execPath, [planner, 'dev', base, candidate], {
        cwd: repo,
        encoding: 'utf8'
      })
    );
    return Object.keys(plan).filter((task) => plan[task]);
  };
  const selected = select(head);
  assert(selected.includes('build:app'), 'Docs must select the site build');
  await t.test('selects the union of both candidates’ checks', () => {
    const [onlyA, onlyB] = [select(a), select(b)];
    assert(!onlyA.includes('check:static-export'));
    assert(!onlyB.includes('check:consumer'));
    assert.deepEqual(
      new Set(selected),
      new Set([...onlyA, ...onlyB]),
      'The group must select what either candidate selects'
    );
  });
  // A superseded group and its replacement are different runs.
  const revision = { base, head, run: 2 };
  const jobs = new Map(
    selected.map((task) => [task, { ...revision, conclusion: 'success' }])
  );

  function produceArtifact(run = revision.run) {
    const checkoutHead = git('rev-parse', 'HEAD');
    const artifact = join(scratch, `${run}-${checkoutHead}`);
    mkdirSync(artifact);
    const docs = join(repo, 'docs');
    const pack = Object.fromEntries(
      readdirSync(docs).map((file) => [
        file,
        readFileSync(join(docs, file), 'utf8')
      ])
    );
    const site = Object.values(pack)
      .map((markdown) => `<h1>${markdown.trim().slice(2)}</h1>`)
      .join('\n');
    writeFileSync(join(artifact, 'checkout.html'), site);
    writeFileSync(join(artifact, 'pack.json'), JSON.stringify(pack));
    writeFileSync(
      join(artifact, 'revision.json'),
      JSON.stringify({ base, head: checkoutHead, run })
    );
    return artifact;
  }

  function accept(artifact, jobEvidence) {
    for (const task of selected) {
      assert.deepEqual(
        jobEvidence.get(task),
        { ...revision, conclusion: 'success' },
        `Missing or invalid job evidence for ${task}`
      );
    }
    assert(existsSync(artifact), 'Missing artifact');
    assert.deepEqual(
      JSON.parse(readFileSync(join(artifact, 'revision.json'), 'utf8')),
      revision,
      'Artifact revision does not match the merge group'
    );
    const site = readFileSync(join(artifact, 'checkout.html'), 'utf8');
    assert.match(site, /<h1>QUEUE-MARKER-A<\/h1>/);
    assert.match(site, /<h1>QUEUE-MARKER-B<\/h1>/);
    const pack = JSON.parse(readFileSync(join(artifact, 'pack.json'), 'utf8'));
    assert.equal(pack['a.md'], '# QUEUE-MARKER-A\n');
    assert.equal(pack['b.md'], '# QUEUE-MARKER-B\n');
  }

  const groupArtifact = produceArtifact();
  await t.test('accepts a group build and pack with both markers', () => {
    accept(groupArtifact, jobs);
  });

  await t.test('rejects missing evidence for a selected job', () => {
    const incompleteJobs = new Map(jobs);
    incompleteJobs.delete('build:app');
    assert.throws(() => accept(groupArtifact, incompleteJobs), /build:app/);
  });

  for (const conclusion of ['failure', 'skipped', 'cancelled']) {
    await t.test(`rejects a selected job that ended as ${conclusion}`, () => {
      const failed = new Map(jobs);
      failed.set('check:consumer', { ...revision, conclusion });
      assert.throws(() => accept(groupArtifact, failed), /check:consumer/);
    });
  }

  await t.test('rejects a missing artifact', () => {
    assert.throws(
      () => accept(join(scratch, 'absent'), jobs),
      /Missing artifact/
    );
  });

  await t.test('rejects the results of a superseded group', () => {
    const superseded = { ...revision, run: 1, conclusion: 'success' };
    const old = new Map(selected.map((task) => [task, superseded]));
    assert.throws(() => accept(groupArtifact, old), /job evidence/);
    assert.throws(
      () => accept(produceArtifact(1), jobs),
      /Artifact revision does not match the merge group/
    );
  });

  git('switch', '-q', '--detach', b);
  const staleArtifact = produceArtifact();
  await t.test('rejects a pack and site built from B alone', () => {
    assert.throws(
      () => accept(staleArtifact, jobs),
      /Artifact revision does not match the merge group/
    );
  });
});
