import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

interface Run {
  id: number;
  run_attempt: number;
  path: string;
  event: string;
  status: string;
  conclusion: string;
  head_branch: string;
  head_sha: string;
  repository: { id: number };
  head_repository: { id: number };
}

function git(...args: string[]) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 8 << 20 });
}

function manifest(blob: string) {
  const { version, ...rest } = JSON.parse(git('cat-file', 'blob', blob));
  if (typeof version !== 'string') throw new Error('Missing package version');
  return JSON.stringify(rest);
}

// Only these regular files can change between the trusted push and the PR.
// The site reads the working docs afresh, including the release pages.
export function compatible(push: string, head: string) {
  const changes = git(
    'diff',
    '--raw',
    '--no-abbrev',
    '--no-renames',
    '-z',
    push,
    head,
    '--'
  ).split('\0');
  for (let i = 0; i < changes.length - 1; i += 2) {
    const [before, after, a, b] = changes[i]!.slice(1).split(' ');
    const path = changes[i + 1]!;
    if (
      ![before, after].every((mode) => mode === '100644' || mode === '000000')
    )
      return false;
    if (
      /^(?:docs\/.+\.md|\.changeset\/[^/]+\.md|(?:packages\/[^/]+\/)?CHANGELOG\.md|apps\/www\/docs-translations\.json|skills\/duxt\/references\/[^/]+\.md|starters\/default\/package\.json)$/.test(
        path
      )
    )
      continue;
    if (
      !/^packages\/[^/]+\/package\.json$/.test(path) ||
      before !== after ||
      manifest(a!) !== manifest(b!)
    )
      return false;
  }
  return true;
}

const source = (run: Run) => `${run.id}-${run.run_attempt}-${run.head_sha}`;

interface Artifact {
  name: string;
  expired: boolean;
  digest: string;
  workflow_run: {
    id: number;
    head_sha: string;
    head_repository_id: number;
    repository_id: number;
  };
}

function api(path: string) {
  return JSON.parse(
    execFileSync(
      'gh',
      [
        'api',
        '--hostname',
        'github.com',
        'repos/kirchDev/duxt/actions/' + path
      ],
      { encoding: 'utf8', timeout: 5000 }
    )
  );
}

export function select(
  runs: Run[],
  repo: number,
  head: string,
  artifacts: (run: Run) => Artifact[]
) {
  if (!Number.isSafeInteger(repo) || repo <= 0) return;
  for (const run of runs) {
    if (
      run.repository?.id !== repo ||
      run.head_repository?.id !== repo ||
      run.path !== '.github/workflows/ci.yml' ||
      run.event !== 'push' ||
      run.status !== 'completed' ||
      run.conclusion !== 'success' ||
      run.head_branch !== 'dev' ||
      !/^[a-f0-9]{40}$/.test(run.head_sha) ||
      ![run.id, run.run_attempt].every((n) => Number.isSafeInteger(n) && n > 0)
    )
      continue;
    try {
      git(
        'merge-base',
        '--is-ancestor',
        run.head_sha,
        'refs/remotes/origin/dev'
      );
      git('merge-base', '--is-ancestor', run.head_sha, head);
      if (!compatible(run.head_sha, head)) continue;
      // Some successful pushes could not establish public sources. A job
      // rerun can also leave only artifacts of an earlier attempt.
      if (
        artifacts(run).some(
          (a) =>
            a.name === 'ci-editions-' + source(run) &&
            a.expired === false &&
            /^sha256:[a-f0-9]{64}$/.test(a.digest) &&
            a.workflow_run?.id === run.id &&
            a.workflow_run.head_sha === run.head_sha &&
            a.workflow_run.repository_id === repo &&
            a.workflow_run.head_repository_id === repo
        )
      )
        return run;
    } catch {
      // Rewritten history or an unavailable object is a cache miss.
    }
  }
}

if (import.meta.main) {
  const { GITHUB_REPOSITORY, GITHUB_REPOSITORY_ID, GITHUB_SHA, GITHUB_OUTPUT } =
    process.env;
  if (
    !GITHUB_OUTPUT ||
    GITHUB_REPOSITORY !== 'kirchDev/duxt' ||
    git('rev-parse', 'HEAD').trim() !== GITHUB_SHA
  ) {
    throw new Error('Cannot identify the CI checkout');
  }
  const run = select(
    api('workflows/ci.yml/runs?branch=dev&event=push&status=success&per_page=6')
      .workflow_runs,
    Number(GITHUB_REPOSITORY_ID),
    GITHUB_SHA,
    (run) =>
      api(`runs/${run.id}/artifacts?name=ci-editions-${source(run)}`).artifacts
  );
  if (run) {
    console.log(`Looking for public editions from ${source(run)}`);
    appendFileSync(GITHUB_OUTPUT, `run=${run.id}\nsource=${source(run)}\n`);
  }
}
