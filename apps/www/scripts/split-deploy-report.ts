import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Timing = {
  part: number;
  download: number;
  start: number;
  end: number;
};
type Job = {
  name: string;
  conclusion: string | null;
  started_at: string;
  completed_at: string;
  steps: {
    name: string;
    started_at: string | null;
    completed_at: string | null;
    conclusion: string;
  }[];
};

const temp = process.env.RUNNER_TEMP!;
const json = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

// A successful preparation visible to another assembly job has handed back
// the matrix. The runner producing this report is still in progress.
export function deferredPreparationMs(jobs: Omit<Job, 'steps'>[]) {
  const job = jobs.find(
    ({ name, conclusion }) =>
      name === 'Build www / Prepare and assemble www' &&
      conclusion === 'success'
  );
  return job ? Date.parse(job.completed_at) - Date.parse(job.started_at) : 0;
}

function report() {
  const { parts, routes, buildId } = json<{
    parts: number;
    routes: { path: string; group?: string }[];
    buildId: string;
  }>(join(temp, 'plan/plan.json'));
  const values = Array.from({ length: parts }, (_, index) =>
    json<Timing>(join(temp, 'shards', String(index + 1), 'timing.json'))
  );
  const jobs = json<{ jobs: Job[] }[]>(join(temp, 'jobs.json')).flatMap(
    ({ jobs }) => jobs
  );
  const byName = (name: string) => {
    const job = jobs.find((entry) => entry.name.split(' / ').at(-1) === name);
    if (!job) throw new Error(`Job timing unavailable for ${name}`);
    return job;
  };
  const uploadMs = (job: Job) => {
    const step = job.steps.find(
      ({ name, conclusion }) =>
        name.includes('actions/upload-artifact') && conclusion === 'success'
    );
    if (!step?.started_at || !step.completed_at)
      throw new Error(`Upload timing unavailable for ${job.name}`);
    return Date.parse(step.completed_at) - Date.parse(step.started_at);
  };
  const duration = (job: Job) =>
    Date.parse(job.completed_at) - Date.parse(job.started_at);
  const started = Number(process.env.INVENTORY_STARTED);
  const finished = Number(process.env.ASSEMBLY_FINISHED);
  const shipped = Number(process.env.ASSEMBLY_SHIPPED);
  const assemblyStarted = Number(process.env.ASSEMBLY_STARTED);
  const inventory = byName('Prepare inventory');
  const renders = values.map(({ part }) => byName(`Render shard ${part}`));
  const lastRender = Math.max(
    ...renders.map((job) => Date.parse(job.completed_at))
  );
  const uploads = renders.map(uploadMs);
  const slowest = values.reduce((a, b) =>
    a.end - a.start > b.end - b.start ? a : b
  );
  const fastest = Math.min(...values.map(({ start, end }) => end - start));
  const cached = values.flatMap(
    ({ part }) =>
      json<{ routes: { route: string; cache?: string }[] }>(
        join(temp, 'shards', String(part), 'part.json')
      ).routes
  );
  const groups = new Map(routes.map(({ path, group }) => [path, group]));
  const samples = cached.filter(({ cache }) => cache === 'sample');
  const hitCount = cached.filter(({ cache }) => cache === 'hit').length;
  const timeouts = values.reduce(
    (total, { part }) =>
      total +
      Number(
        readFileSync(join(temp, 'shards', String(part), 'og-timeouts'), 'utf8')
      ),
    0
  );
  const deferred = deferredPreparationMs(jobs);
  const consumed =
    deferred +
    duration(inventory) +
    renders.reduce((total, job) => total + duration(job), 0) +
    shipped -
    Number(process.env.ASSEMBLY_RUNNER);

  console.log('## Split prerender');
  console.log('');
  console.log(
    `- ${parts} shards validated all ${routes.length} planned routes. Build ID \`${buildId}\`.`
  );
  console.log(
    `- Inventory and packing took ${seconds(Number(process.env.INVENTORY_SHIPPED) - started - uploadMs(inventory))}, plus ${seconds(uploadMs(inventory))} to upload.`
  );
  console.log(`- Whole inventory job: ${seconds(duration(inventory))}.`);
  console.log(
    `- Slowest render was shard ${slowest.part} at ${seconds(slowest.end - slowest.start)}.`
  );
  console.log(
    `- Fastest-to-slowest spread: ${seconds(slowest.end - slowest.start - fastest)}.`
  );
  for (const { part, start, end } of values)
    console.log(`  - Shard ${part}: ${seconds(end - start)}.`);
  console.log(
    `- Shard setup including downloads and unpacking ranged from ${seconds(Math.min(...values.map((t) => t.start - t.download)))} to ${seconds(Math.max(...values.map((t) => t.start - t.download)))}. Shard uploads ranged from ${seconds(Math.min(...uploads))} to ${seconds(Math.max(...uploads))}.`
  );
  console.log(
    `- Assembly runner setup before Nuxt: ${seconds(assemblyStarted - Number(process.env.ASSEMBLY_DOWNLOAD))}. Assembly including any wait for shards: ${seconds(finished - assemblyStarted)}.`
  );
  console.log(
    `- Last successful render job through assembly upload: ${seconds(shipped - lastRender)}.`
  );
  console.log(
    `- Consolidated assembly through upload: ${seconds(shipped - Number(process.env.ASSEMBLY_RUNNER))}. Routes: ${seconds(Number(process.env.ROUTES_MS))}. Static SEO and payload headers: ${seconds(Number(process.env.SEO_MS))}. Links against the baseline: ${seconds(Number(process.env.LINKS_MS))}. Archive packing: ${seconds(Number(process.env.PACK_MS))}.`
  );
  console.log(
    `- Inventory runner start through assembly upload: ${seconds(shipped - Number(process.env.INVENTORY_RUNNER))}. About ${(consumed / 60_000).toFixed(1)} runner minutes.`
  );
  if (deferred)
    console.log(
      `- Includes ${seconds(deferred)} of preparation before returning to sequential assembly.`
    );
  console.log(
    `- Page cache: ${hitCount} reused, ${samples.length} compared byte for byte. Generation \`${process.env.PAGE_CACHE_KEY || 'none'}\`, seed \`${process.env.PAGE_CACHE_SEED}\`.`
  );
  for (const { route } of samples)
    console.log(`  - ${groups.get(route)}: \`${route}\`.`);
  console.log(`- OG image render timeouts reported by shards: ${timeouts}.`);
  if (timeouts)
    console.error(
      `::warning::${timeouts} OG image render timeouts across shards.`
    );
}

if (import.meta.main) report();
