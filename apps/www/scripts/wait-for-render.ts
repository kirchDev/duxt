import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

type Job = {
  name: string;
  run_id: number;
  run_attempt: number;
  status: string;
  conclusion: string | null;
};

/** A partial API response, an earlier attempt or a job still uploading is not a handover. */
export function completedShards(
  jobs: Job[],
  parts: number[],
  run: number,
  attempt: number
) {
  const planned = new Set(parts);
  const seen = new Set<number>();
  for (const job of jobs) {
    const part = /^Build www \/ Render shard (\d+)$/.exec(job.name);
    if (!part) continue;
    const index = Number(part[1]);
    if (
      job.run_id !== run ||
      job.run_attempt !== attempt ||
      !planned.has(index) ||
      seen.has(index)
    )
      throw new Error(`Unexpected render job: ${job.name}`);
    seen.add(index);
    if (job.status !== 'completed') continue;
    if (job.conclusion !== 'success')
      throw new Error(`${job.name} ended with ${job.conclusion}`);
    planned.delete(index);
  }
  return parts.filter((part) => !planned.has(part));
}

export function renderMatrix(value: string) {
  const parts: number[] = JSON.parse(value);
  if (
    !Array.isArray(parts) ||
    !parts.length ||
    parts.length > 256 ||
    parts.some((part, index) => part !== index + 1)
  )
    throw new Error('Missing or invalid render matrix.');
  return parts;
}

/** Match the completed suffixes, then their complement, with download-artifact's Minimatch. */
export function downloadBatches(done: number[], parts: number[]) {
  if (done.length < parts.length / 2) return;
  if (done.length === parts.length) return { first: '', rest: '*' };
  const group = `(${done.join('|')})`;
  return { first: `@${group}`, rest: `!${group}` };
}

/** Poll briefly when the last jobs finish together, then back off for a slow renderer. */
export function pollSchedule() {
  let previous: number | undefined;
  let interval = 0;
  return (pending: number) => {
    interval =
      previous === pending
        ? Math.min(15_000, interval * 2)
        : pending <= 2
          ? 3000
          : 10_000;
    previous = pending;
    return interval;
  };
}

type Tracker = {
  run: number;
  attempt: number;
  parts: number[];
  first: boolean;
  list: () => Job[];
  remaining: () => number;
  sleep: (ms: number) => Promise<void>;
};

/** Only loss of the scheduling signal may defer preparation. Invalid or failed jobs are fatal. */
export async function waitForRender({
  run,
  attempt,
  parts,
  first,
  list,
  remaining,
  sleep
}: Tracker) {
  const interval = pollSchedule();
  let failures = 0;
  let previous: number | undefined;
  while (remaining() > 0) {
    let jobs: Job[];
    try {
      jobs = list();
      failures = 0;
    } catch {
      if (++failures === 6) return;
      await sleep(
        Math.max(0, Math.min(remaining(), 5000 * 2 ** (failures - 1)))
      );
      continue;
    }
    const done = completedShards(jobs, parts, run, attempt);
    if (remaining() <= 0) return;
    const pending = parts.length - done.length;
    if (previous !== pending)
      console.log(`${done.length} of ${parts.length} render jobs succeeded.`);
    if (first || pending === 0) {
      const batch = downloadBatches(done, parts);
      if (batch) return batch;
    }
    previous = pending;
    await sleep(Math.min(interval(pending), remaining()));
  }
}

if (import.meta.main) {
  const parts = renderMatrix(process.env.PARTS!);
  const first = process.argv.includes('--first');
  const run = Number(process.env.GITHUB_RUN_ID);
  const attempt = Number(process.env.GITHUB_RUN_ATTEMPT);
  const endpoint = `repos/${process.env.GITHUB_REPOSITORY}/actions/runs/${run}/attempts/${attempt}/jobs?per_page=100`;
  // Give a long-running matrix back to the original job before it can consume
  // the assembly budget. The two waits share the same runner start time.
  const budget = 20 * 60_000;
  const started = Number(process.env.ASSEMBLY_RUNNER);
  if (!Number.isSafeInteger(started) || started <= 0)
    throw new Error('Missing assembly start.');
  const until = performance.now() + budget - Math.max(0, Date.now() - started);
  const remaining = () => until - performance.now();
  const result = await waitForRender({
    run,
    attempt,
    parts,
    first,
    remaining,
    sleep: (ms) => delay(ms),
    list() {
      const pages: { jobs: Job[] }[] = JSON.parse(
        execFileSync('gh', ['api', '--paginate', '--slurp', endpoint], {
          encoding: 'utf8',
          timeout: Math.max(1, Math.min(30_000, Math.floor(remaining()))),
          maxBuffer: 8 * 1024 * 1024
        })
      );
      return pages.flatMap((page) => page.jobs);
    }
  });
  const output = process.env.GITHUB_OUTPUT!;
  if (!result) {
    console.log(
      '::warning::Waiting for the render matrix in the ordinary assembly job.'
    );
    writeFileSync(join(process.env.RUNNER_TEMP!, 'duxt-defer-assembly'), '', {
      flag: 'wx'
    });
    appendFileSync(output, 'deferred=true\n');
  } else if (first) {
    appendFileSync(output, `first=${result.first}\nrest=${result.rest}\n`);
  } else appendFileSync(output, 'ready=true\n');
}
