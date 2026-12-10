/**
 * `pnpm check:offline` — the gate of the AI work loops, which verify a change
 * where there is no network (`verify` in `.tituskirch-skills.json`).
 *
 * It runs the tasks of `pnpm check` that `offline-gate.ts` lists, with
 * `DUXT_OFFLINE=1`: the site then reads every source off this disk
 * (`apps/www/app/site-sources.ts`). Nothing else sets that variable, so
 * `pnpm check`, CI and the deploys are untouched.
 *
 * A missing tag, a missing browser, or a browser that cannot start ends the
 * gate before the first task with status 3. A failing task ends it with status 1.
 */
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { browserPath, probeBrowser } from '../apps/www/scripts/browser.ts';
import {
  OFFLINE_EDITIONS,
  unpackOfflineEditions,
  verifyRefTags
} from '../apps/www/scripts/offline-editions.ts';
import { OFFLINE_ARGUMENTS, OFFLINE_STEPS } from './offline-gate.ts';

const repository = join(import.meta.dirname, '..');

function unavailable(reason: string): never {
  console.error(`\n${reason}\n`);
  process.exit(3);
}

const browser = browserPath();
if (!browser)
  unavailable(
    'check:offline is unavailable: no Chromium-family browser was found. ' +
      'Put one on PATH (in a verifier: `--tool <its directory>`) or point ' +
      'DUXT_BROWSER at it.'
  );

const executablePath = resolve(browser);
try {
  await probeBrowser(executablePath);
} catch (error) {
  unavailable(
    `check:offline is unavailable: the browser at ${executablePath} could not start.\n` +
      (error as Error).message
  );
}

// The released editions, unpacked from the tags `verifyRefs` names — before the
// first task, since the typecheck already reads the site's sources.
try {
  unpackOfflineEditions({
    repository,
    tags: verifyRefTags(repository),
    into: join(repository, OFFLINE_EDITIONS)
  });
} catch (error) {
  unavailable((error as Error).message);
}

const env = {
  ...process.env,
  DUXT_OFFLINE: '1',
  DUXT_BROWSER: executablePath,
  // pnpm would reinstall before each script, into dependencies a verifier
  // mounts read-only and from a registry it cannot reach.
  pnpm_config_verify_deps_before_run: 'false',
  // Nuxt's CLI keeps its build lock in `node_modules/.cache`, read-only there
  // too. The site's own claim (`nuxt-process-guard.ts`) still guards the root.
  NUXT_LOCK: '0',
  DO_NOT_TRACK: '1',
  NUXT_TELEMETRY_DISABLED: '1',
  TURBO_TELEMETRY_DISABLED: '1'
};

for (const step of OFFLINE_STEPS) {
  console.log(`\n── check:offline · ${step} ──`);
  const { status, error } = spawnSync(
    'pnpm',
    [step, ...(OFFLINE_ARGUMENTS[step] ?? [])],
    { cwd: repository, env, stdio: 'inherit' }
  );
  if (error) throw error;
  if (status !== 0) {
    console.error(`\ncheck:offline failed at ${step}.`);
    process.exit(1);
  }
}
console.log(`\ncheck:offline passed: ${OFFLINE_STEPS.length} tasks.`);
