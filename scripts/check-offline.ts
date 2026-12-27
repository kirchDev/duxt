import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';
import { browserPath, probeBrowser } from '../apps/www/scripts/browser.ts';
import { FEW_RELEASES } from '../apps/www/app/edition-tags.ts';
import {
  OFFLINE_EDITIONS,
  unpackOfflineEditions
} from '../apps/www/scripts/offline-editions.ts';
import {
  changedOfflinePaths,
  OFFLINE_BASE,
  OFFLINE_EXCLUSIONS,
  offlineGatePlan
} from './offline-gate.ts';

const repository = join(import.meta.dirname, '..');
const paths = changedOfflinePaths(repository);
const { run, skipped } = offlineGatePlan(paths);

console.log(
  paths
    ? `check:offline selected tasks for ${paths.length} changed path(s) against ${OFFLINE_BASE}.`
    : `check:offline has no changed paths to classify against ${OFFLINE_BASE}. Running all retained tasks.`
);
for (const [task, reason] of Object.entries(skipped)) {
  const ci = Object.hasOwn(OFFLINE_EXCLUSIONS, task) ? ' (CI)' : '';
  console.log(`check:offline skipped ${task}${ci} — ${reason}`);
}

function unavailable(reason: string): never {
  console.error(`check:offline is unavailable: ${reason}`);
  process.exit(3);
}

const env: NodeJS.ProcessEnv = {
  ...process.env,
  DUXT_OFFLINE: '1',
  // pnpm and Nuxt normally write to node_modules, which is read-only here.
  pnpm_config_verify_deps_before_run: 'false',
  NUXT_LOCK: '0',
  DO_NOT_TRACK: '1',
  NUXT_TELEMETRY_DISABLED: '1',
  TURBO_TELEMETRY_DISABLED: '1'
};

const needsTests = run.includes('test');
const needsAppTypes = run.includes('typecheck:app');
if (needsTests || run.includes('check:skill-references')) {
  const browser = browserPath();
  if (!browser)
    unavailable(
      'the selected browser checks need Chromium on PATH or in DUXT_BROWSER.'
    );
  const executablePath = resolve(browser);
  try {
    await probeBrowser(executablePath);
  } catch (error) {
    unavailable(
      `the browser at ${executablePath} could not start.\n${(error as Error).message}`
    );
  }
  env.DUXT_BROWSER = executablePath;
}

if (needsTests || needsAppTypes) {
  try {
    unpackOfflineEditions({
      repository,
      tags: FEW_RELEASES,
      into: join(repository, OFFLINE_EDITIONS)
    });
  } catch (error) {
    unavailable((error as Error).message);
  }
}

function check(task: string, args: string[] = [task]): Promise<boolean> {
  const start = performance.now();
  console.log(`── check:offline · ${task} ──`);
  return new Promise((done) => {
    const child = spawn('pnpm', args, {
      cwd: repository,
      env,
      stdio: 'inherit'
    });
    child.on('error', (error) => unavailable(error.message));
    child.on('close', (status, signal) => {
      const wall = ((performance.now() - start) / 1000).toFixed(1);
      console.log(
        `check:offline ${status === 0 ? 'passed' : 'failed'} ${task} in ${wall}s${signal ? ` (${signal})` : ''}.`
      );
      done(status === 0);
    });
  });
}

async function checkApp() {
  // Vitest reads the generated site's tsconfig, so tests must wait for Nuxt.
  const prepared = needsAppTypes
    ? await check('typecheck:app')
    : await check('nuxt prepare', [
        '--filter',
        'www',
        '--filter',
        'demo',
        'exec',
        'nuxt',
        'prepare'
      ]);
  if (!prepared) {
    if (needsTests)
      console.log(
        'check:offline skipped test — Nuxt did not generate the site types.'
      );
    return false;
  }
  // Turbo and Vitest otherwise allocate workers independently on the shared host.
  return (
    !needsTests ||
    check('test', [
      'test',
      '--concurrency=3',
      '--',
      '--configLoader',
      'runner',
      '--maxWorkers=4'
    ])
  );
}

const checks = run
  .filter((task) => task !== 'test' && task !== 'typecheck:app')
  .map((task) => check(task));
if (needsTests || needsAppTypes) checks.push(checkApp());

const results = await Promise.all(checks);
if (results.includes(false)) process.exitCode = 1;
