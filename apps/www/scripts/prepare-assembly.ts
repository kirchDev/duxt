import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Only used by the speculative www job on Linux. Stop its own process group
 * if the coordinator gives the unassembled shards back to the matrix job.
 * A failed build, a cancellation or a handover already made cannot defer.
 */
export async function prepareAssembly(
  runner: string,
  command: string,
  args: string[]
) {
  const child = spawn(command, args, { stdio: 'inherit', detached: true });
  let cancelled = false;
  let forced = false;
  let escalate: NodeJS.Timeout | undefined;
  const signalGroup = (signal: NodeJS.Signals) => {
    if (!child.pid) return false;
    try {
      process.kill(-child.pid, signal);
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
      return false;
    }
  };
  const stop = () => {
    if (escalate || child.exitCode !== null || child.signalCode !== null)
      return;
    if (signalGroup('SIGTERM')) {
      escalate = setTimeout(() => {
        forced = signalGroup('SIGKILL');
      }, 1000);
    }
  };
  const cancel = () => {
    cancelled = true;
    stop();
  };
  const marker = join(runner, 'duxt-defer-assembly');
  const shards = join(runner, 'shards');
  let deferred = false;
  const timer = setInterval(() => {
    if (!deferred && existsSync(marker) && !existsSync(shards)) {
      deferred = true;
      stop();
    }
  }, 250);
  process.on('SIGINT', cancel);
  process.on('SIGTERM', cancel);
  try {
    const [code, signal] = await once(child, 'exit');
    if (
      deferred &&
      !cancelled &&
      escalate &&
      (signal === 'SIGTERM' || (forced && signal === 'SIGKILL')) &&
      !existsSync(shards)
    )
      return;
    if (cancelled || code !== 0 || !existsSync(shards) || existsSync(marker))
      throw new Error(`Worker assembly stopped (${signal ?? code}).`);
  } finally {
    clearInterval(timer);
    // The launcher can exit before a child that ignored the group signal.
    if (escalate) {
      clearTimeout(escalate);
      if (!forced) signalGroup('SIGKILL');
    }
    process.off('SIGINT', cancel);
    process.off('SIGTERM', cancel);
  }
}

if (import.meta.main)
  await prepareAssembly(
    process.env.RUNNER_TEMP!,
    process.argv[2]!,
    process.argv.slice(3)
  );
