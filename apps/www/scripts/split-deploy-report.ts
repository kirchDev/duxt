import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

type Manifest = {
  files: Record<string, string>;
  elapsed: number;
};
type Timing = {
  part: number;
  download: number;
  start: number;
  end: number;
};
type Job = {
  name: string;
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
const publicDir = fileURLToPath(new URL('../.output/public/', import.meta.url));
const json = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const page = (path: string) => path.endsWith('.html') && !path.startsWith('_');

function manifest(elapsed: number): Manifest {
  if (!Number.isFinite(elapsed) || elapsed <= 0)
    throw new Error('Provide the elapsed time of the validated build.');
  const files: Manifest['files'] = {};
  for (const entry of readdirSync(publicDir, {
    recursive: true,
    withFileTypes: true
  })) {
    if (entry.isDirectory()) continue;
    const path = join(entry.parentPath, entry.name);
    const name = relative(publicDir, path);
    if (!entry.isFile()) throw new Error(`Unsupported public output: ${name}`);
    const exact =
      page(name) ||
      /(?:^|\/)_payload\.(?:json|js)$/.test(name) ||
      /^(?:_nuxt\/builds\/|sitemap|__sitemap__\/|robots\.txt$|_headers$|_redirects$)/.test(
        name
      );
    files[name] = exact
      ? createHash('sha256').update(readFileSync(path)).digest('hex')
      : '';
  }
  if (!Object.keys(files).some(page)) throw new Error('No public HTML pages.');
  return { files, elapsed };
}

function compare() {
  const baseline = json<Manifest>(join(temp, 'unsplit-output.json'));
  const split = json<Manifest>(join(temp, 'split-output.json'));
  const paths = [
    ...new Set([...Object.keys(baseline.files), ...Object.keys(split.files)])
  ].sort();
  const differences = [];
  for (const path of paths) {
    if (!Object.hasOwn(baseline.files, path)) differences.push(`extra ${path}`);
    else if (!Object.hasOwn(split.files, path))
      differences.push(`missing ${path}`);
    else if (baseline.files[path] !== split.files[path])
      differences.push(`changed ${path}`);
  }
  console.log('## Split and unsplit Workers builds');
  console.log('');
  console.log(
    `- Unsplit full crawl and validation took ${seconds(baseline.elapsed)}.`
  );
  console.log(
    `- Split inventory through validation took ${seconds(split.elapsed)}.`
  );
  console.log(
    `- Split elapsed-time reduction was ${seconds(baseline.elapsed - split.elapsed)}.`
  );
  console.log(
    `- ${Object.keys(baseline.files).filter(page).length} ordinary HTML pages and ${Object.keys(split.files).filter(page).length} assembled HTML pages.`
  );
  console.log(
    `- ${paths.length} public file paths compared, with ${differences.length} differences.`
  );
  if (differences.length) {
    for (const difference of differences.slice(0, 40))
      console.log(`  - ${difference}`);
    process.exitCode = 1;
  }
}

function report() {
  const { parts, routes, buildId } = json<{
    parts: number;
    routes: unknown[];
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
  const assemblyStarted = Number(process.env.ASSEMBLY_STARTED);
  const inventory = byName('Prepare www inventory');
  const renders = values.map(({ part }) => byName(`Render www shard ${part}`));
  const uploads = renders.map(uploadMs);
  const slowest = values.reduce((a, b) =>
    a.end - a.start > b.end - b.start ? a : b
  );
  const timeouts = values.reduce(
    (total, { part }) =>
      total +
      Number(
        readFileSync(join(temp, 'shards', String(part), 'og-timeouts'), 'utf8')
      ),
    0
  );
  const consumed =
    duration(inventory) +
    renders.reduce((total, job) => total + duration(job), 0) +
    finished -
    Number(process.env.ASSEMBLY_RUNNER);

  console.log('## Split prerender');
  console.log('');
  if (process.env.MEASUREMENT === 'true')
    console.log(
      `- Both builds started with ${process.env.BENCHMARK_OG_CACHE ? `OG cache \`${process.env.BENCHMARK_OG_CACHE}\`` : 'cold OG caches'}.`
    );
  console.log(
    `- ${parts} shards validated all ${routes.length} planned routes. Build ID \`${buildId}\`.`
  );
  console.log(
    `- Inventory and packing took ${seconds(Number(process.env.INVENTORY_SHIPPED) - started - uploadMs(inventory))}, plus ${seconds(uploadMs(inventory))} to upload.`
  );
  console.log(
    `- Slowest render was shard ${slowest.part} at ${seconds(slowest.end - slowest.start)}.`
  );
  console.log(
    `- Shard downloads and unpacking ranged from ${seconds(Math.min(...values.map((t) => t.start - t.download)))} to ${seconds(Math.max(...values.map((t) => t.start - t.download)))}. Shard uploads ranged from ${seconds(Math.min(...uploads))} to ${seconds(Math.max(...uploads))}.`
  );
  console.log(
    `- Assembly runner downloads and unpacking took ${seconds(assemblyStarted - Number(process.env.ASSEMBLY_DOWNLOAD))}. Assembly and whole-site checks took ${seconds(finished - assemblyStarted)}.`
  );
  console.log(
    `- Inventory through validated assembly took ${seconds(finished - started)} and used ${(consumed / 60_000).toFixed(1)} runner minutes.`
  );
  console.log(`- OG image render timeouts reported by shards: ${timeouts}.`);
  if (timeouts)
    console.error(
      `::warning::${timeouts} OG image render timeouts across shards.`
    );
}

const [, , mode, elapsed] = process.argv;
if (mode === 'manifest') console.log(JSON.stringify(manifest(Number(elapsed))));
else if (mode === 'compare') compare();
else report();
