import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

  function createCandidate(branch, file, heading) {
    git('switch', '-qc', branch, base);
    mkdirSync(join(repo, 'docs'));
    writeFileSync(join(repo, 'docs', file), `# ${heading}\n`);
    git('add', 'docs');
    git('commit', '-qm', `Add ${file}`);
    return git('rev-parse', 'HEAD');
  }

  const a = createCandidate('candidate-a', 'a.md', 'QUEUE-MARKER-A');
  const b = createCandidate('candidate-b', 'b.md', 'QUEUE-MARKER-B');
  git('switch', '-qc', 'group', a);
  git('merge', '-qm', 'Combine A and B', b);
  const head = git('rev-parse', 'HEAD');
  git('merge-base', '--is-ancestor', base, head);

  const plan = JSON.parse(
    execFileSync(process.execPath, [planner, 'dev', base, head], {
      cwd: repo,
      encoding: 'utf8'
    })
  );
  assert.equal(plan['build:app'], true, 'Docs must select the site build');
  const selected = Object.keys(plan).filter((task) => plan[task]);
  const revision = { base, head };
  const jobs = new Map(
    selected.map((task) => [task, { ...revision, conclusion: 'success' }])
  );

  function produceArtifact() {
    const checkoutHead = git('rev-parse', 'HEAD');
    const artifact = join(scratch, checkoutHead);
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
      JSON.stringify({ base, head: checkoutHead })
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

  git('switch', '-q', '--detach', b);
  const staleArtifact = produceArtifact();
  await t.test('rejects a pack and site built from B alone', () => {
    assert.throws(
      () => accept(staleArtifact, jobs),
      /Artifact revision does not match the merge group/
    );
  });
});
