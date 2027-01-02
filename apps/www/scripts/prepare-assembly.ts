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
  const stop = () => {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      try {
        process.kill(-child.pid, 'SIGTERM');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
      }
    }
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
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  try {
    const [code, signal] = await once(child, 'exit');
    if (deferred && signal === 'SIGTERM' && !existsSync(shards)) return;
    if (code !== 0 || !existsSync(shards) || existsSync(marker))
      throw new Error(`Worker assembly stopped (${signal ?? code}).`);
  } finally {
    clearInterval(timer);
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
  }
}

if (import.meta.main)
  await prepareAssembly(
    process.env.RUNNER_TEMP!,
    process.argv[2]!,
    process.argv.slice(3)
  );
