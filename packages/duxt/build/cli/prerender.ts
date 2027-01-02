import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readlinkSync,
  renameSync,
  rmSync,
  rmdirSync
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { loadNuxt, buildNuxt } from 'nuxt/kit';
import type { DuxtPrerenderCommand } from './cli';
import {
  awaitShardSet,
  hashBytes,
  readPlan,
  verifyShardSet
} from '../prerender/plan';
import { setupSplitPrerender } from '../prerender/build';
import { beginSourceSnapshot } from '../prerender/source-snapshot';

export async function duxtPrerender(command: DuxtPrerenderCommand) {
  const planPath = resolve(command.plan);
  const plan =
    command.operation === 'inventory'
      ? undefined
      : readPlan(join(planPath, 'plan.json'));
  if (command.operation === 'render' && plan?.parts !== command.parts)
    throw new Error(
      `The inventory calls for ${plan?.parts} shards, received ${command.parts}.`
    );
  if (command.operation === 'assemble' && plan && !command.waitForShards)
    verifyShardSet(plan, resolve(command.shards));

  const output =
    command.operation === 'inventory' ? planPath : resolve(command.output);
  if (existsSync(output)) throw new Error(`Output already exists: ${output}`);

  const staging = mkdtempSync(join(dirname(output), '.duxt-prerender-'));
  const result = join(staging, 'result');
  const lock = join(
    dirname(output),
    `.duxt-prerender-${hashBytes(output)}.lock`
  );
  const stopped = new Error(
    'Split prerender completed without compiling the deployment bundle.'
  );

  const nodeEnv = process.env.NODE_ENV;
  let locked = false;
  let clearSnapshot: (() => void) | undefined;
  try {
    mkdirSync(lock);
    locked = true;
    if (!plan) mkdirSync(result);
    clearSnapshot = beginSourceSnapshot(plan ? planPath : result, !plan);
    process.env.NODE_ENV = 'production';
    const nuxt = await loadNuxt({
      cwd: process.cwd(),
      dev: false,
      ready: false,
      dotenv: true,
      overrides: {
        buildDir: '.nuxt',
        experimental: { buildCache: false },
        telemetry: false
      }
    });
    try {
      setupSplitPrerender(nuxt, command, plan, result, staging, stopped);
      if (command.operation === 'assemble' && plan && command.waitForShards) {
        const { shards, waitForShards } = command;
        // Nuxt can build the client and server from the inventory. Nitro
        // first consumes shard data when it stages Worker transforms.
        nuxt.hook('nitro:build:before', async () => {
          const started = performance.now();
          await awaitShardSet(plan, resolve(shards), waitForShards);
          console.log(
            `Waited for and verified all ${plan.parts} shards in ${Math.round(performance.now() - started)} ms.`
          );
        });
      }
      await nuxt.ready();
      await buildNuxt(nuxt).catch((error: unknown) => {
        if (error !== stopped) throw error;
      });
    } finally {
      await nuxt.close();
      const dist = join(nuxt.options.rootDir, 'dist');
      if (
        lstatSync(dist, { throwIfNoEntry: false })?.isSymbolicLink() &&
        resolve(dirname(dist), readlinkSync(dist)) === join(result, 'public')
      )
        rmSync(dist);
    }
    const receipt =
      command.operation === 'inventory' ? join(result, 'plan.json') : result;
    if (!existsSync(receipt))
      throw new Error('The build did not produce split prerender output.');
    if (existsSync(output)) throw new Error(`Output already exists: ${output}`);
    renameSync(result, output);
    console.log(output);
  } finally {
    clearSnapshot?.();
    if (nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnv;
    rmSync(staging, { recursive: true, force: true });
    if (locked) rmdirSync(lock);
  }
}
