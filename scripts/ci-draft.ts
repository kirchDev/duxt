import { appendFileSync, readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';

interface Revision {
  ref: string;
  sha: string;
  repo: { id: number };
}

interface Pull {
  number: number;
  base: Revision;
  stack?: { base: { ref: string } } | null;
  head: Revision;
  state: string;
  draft: boolean;
  merge_commit_sha: string;
}

interface Run {
  id: number;
  display_title: string;
  event: string;
  path: string;
  head_sha: string;
  repository: { id: number };
  head_repository: { id: number };
  pull_requests: Pull[];
  run_attempt: number;
  status: string;
  conclusion: string | null;
}

interface Job {
  name: string;
  status: string;
  conclusion: string;
  steps: { name: string; conclusion: string }[];
}

interface Candidate {
  repository: number;
  pull: number;
  head: string;
  baseRef: string;
  base: string;
  merge: string;
  fingerprint: string;
}

// Keep the registry audit fresh. Site, fixture and build checks can read
// moving remote sources, so their plans need a full run at readiness.
const reusable = new Set([
  'lint',
  'format',
  'typecheck',
  'check:policy',
  'check:previews',
  'check:security'
]);

// A reusable plan never builds the site or packs content. Actions leaves
// skipped matrix job names unexpanded in the jobs API.
const skippedInDraft = new Set([
  'CI / Supersede draft',
  'CI / Build (pack)',
  'CI / Prepare ${{ matrix.name }}'
]);

/** An inner layer of a native stack lands on the stack's trunk, not its base. */
const landsOnDev = (pull: Pull) =>
  (pull.stack?.base.ref ?? pull.base.ref) === 'dev';

export async function findDraftVerification(
  candidate: Candidate,
  selected: Record<string, boolean>,
  read: (path: string) => Promise<unknown>,
  wait: () => Promise<boolean>
): Promise<number | undefined> {
  if (
    !candidate.fingerprint ||
    selected['check:security'] !== true ||
    Object.entries(selected).some(([task, run]) => run && !reusable.has(task))
  )
    return;

  const workflow = '.github/workflows/ci.yml';
  const title = `Dev draft CI #${candidate.pull} at ${candidate.merge}`;
  const matchesPull = (pull: Pull) =>
    pull.number === candidate.pull &&
    pull.base.ref === candidate.baseRef &&
    pull.base.repo.id === candidate.repository &&
    pull.head.repo.id === candidate.repository &&
    pull.head.sha === candidate.head &&
    pull.base.sha === candidate.base;
  const matchesRun = (run: Run) =>
    Number.isSafeInteger(run.id) &&
    run.id > 0 &&
    run.event === 'pull_request' &&
    run.path === workflow &&
    run.repository.id === candidate.repository &&
    run.head_repository.id === candidate.repository &&
    run.head_sha === candidate.head &&
    run.display_title === title &&
    run.run_attempt === 1 &&
    run.pull_requests.some(matchesPull);
  const current = async () => {
    const pull = (await read(`pulls/${candidate.pull}`)) as Pull;
    return (
      matchesPull(pull) &&
      landsOnDev(pull) &&
      pull.state === 'open' &&
      pull.draft === false &&
      pull.merge_commit_sha === candidate.merge
    );
  };
  const successful = (job: Job) =>
    job.status === 'completed' && job.conclusion === 'success';

  try {
    if (!(await current())) return;
    const { workflow_runs } = (await read(
      `actions/workflows/ci.yml/runs?event=pull_request&head_sha=${encodeURIComponent(candidate.head)}&per_page=20`
    )) as { workflow_runs: Run[] };
    const prior = workflow_runs.find(matchesRun);
    if (!prior) return;

    const runPath = `actions/runs/${prior.id}`;
    let run = prior;
    while (run.status !== 'completed') {
      if (!(await wait()) || !(await current())) return;
      run = (await read(runPath)) as Run;
      if (run.id !== prior.id || !matchesRun(run)) return;
    }
    if (run.conclusion !== 'success') return;

    const { total_count, jobs } = (await read(
      `${runPath}/attempts/1/jobs?per_page=100`
    )) as { total_count: number; jobs: Job[] };
    const plan = jobs.find((job) => job.name === 'CI / Plan');
    if (
      jobs.length !== total_count ||
      !jobs.every(
        (job) =>
          successful(job) ||
          (skippedInDraft.has(job.name) &&
            job.status === 'completed' &&
            job.conclusion === 'skipped')
      ) ||
      !['CI / Security', 'CI / Static', 'CI / Gate'].every((name) =>
        jobs.some((job) => job.name === name)
      ) ||
      !plan?.steps.some(
        (step) =>
          step.name === `Draft verification inputs ${candidate.fingerprint}` &&
          step.conclusion === 'success'
      )
    )
      return;

    // The attempt and candidate must still match after reading their jobs.
    run = (await read(runPath)) as Run;
    if (
      run.id === prior.id &&
      matchesRun(run) &&
      run.status === 'completed' &&
      run.conclusion === 'success' &&
      (await current())
    )
      return run.id;
  } catch (error) {
    console.log(
      `Draft evidence unavailable: ${error instanceof Error ? error.message : 'unreadable response'}`
    );
  }
}

if (import.meta.main) {
  const env = process.env;
  const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH!, 'utf8'));
  const pull = event.pull_request as Pull;
  if (event.action === 'ready_for_review' && landsOnDev(pull) && !pull.draft) {
    const candidate = {
      repository: Number(env.GITHUB_REPOSITORY_ID),
      pull: pull.number,
      head: pull.head.sha,
      baseRef: pull.base.ref,
      base: pull.base.sha,
      merge: env.GITHUB_SHA!,
      fingerprint: env.FINGERPRINT!
    };
    const deadline = Date.now() + 90_000;
    const run = await findDraftVerification(
      candidate,
      JSON.parse(env.PLAN!),
      async (path) => {
        const response = await fetch(
          `${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}/${path}`,
          {
            headers: {
              Accept: 'application/vnd.github+json',
              Authorization: `Bearer ${env.GH_TOKEN}`
            },
            redirect: 'error',
            signal: AbortSignal.timeout(5_000)
          }
        );
        if (!response.ok)
          throw new Error(`GitHub returned HTTP ${response.status}`);
        return response.json();
      },
      async () => {
        if (Date.now() + 5_000 >= deadline) return false;
        await setTimeout(5_000);
        return true;
      }
    );
    if (run) appendFileSync(env.GITHUB_OUTPUT!, `run=${run}\n`);
  }
}
