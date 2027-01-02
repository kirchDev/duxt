import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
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

if (import.meta.main) {
  const parts = renderMatrix(process.env.PARTS!);
  const first = process.argv.includes('--first');
  const run = Number(process.env.GITHUB_RUN_ID);
  const attempt = Number(process.env.GITHUB_RUN_ATTEMPT);
  const endpoint = `repos/${process.env.GITHUB_REPOSITORY}/actions/runs/${run}/attempts/${attempt}/jobs?per_page=100`;
  let failures = 0;
  let previous: number | undefined;
  for (;;) {
    let jobs: Job[];
    try {
      const pages: { jobs: Job[] }[] = JSON.parse(
        execFileSync('gh', ['api', '--paginate', '--slurp', endpoint], {
          encoding: 'utf8',
          timeout: 30_000,
          maxBuffer: 8 * 1024 * 1024
        })
      );
      jobs = pages.flatMap((page) => page.jobs);
      failures = 0;
    } catch (error) {
      if (++failures === 3) throw error;
      await delay(5000);
      continue;
    }
    const done = completedShards(jobs, parts, run, attempt);
    const pending = parts.length - done.length;
    if (previous !== pending)
      console.log(
        `${parts.length - pending} of ${parts.length} render jobs succeeded.`
      );
    if (first) {
      const batch = downloadBatches(done, parts);
      if (batch) {
        appendFileSync(
          process.env.GITHUB_OUTPUT!,
          `first=${batch.first}\nrest=${batch.rest}\n`
        );
        break;
      }
    } else if (pending === 0) break;
    previous = pending;
    await delay(pending <= 2 ? 3000 : 10_000);
  }
}
