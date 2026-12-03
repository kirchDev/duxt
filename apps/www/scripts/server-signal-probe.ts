/**
 * Preloaded into the built server by `built-server.ts` (`node --import`): when
 * a shutdown signal arrives, write to stderr which one, and what was running
 * at that moment.
 *
 * In a full `pnpm check` the server a check started sometimes shuts down
 * gracefully under it — exit code 0, no signal, which is Nitro answering
 * SIGTERM or SIGINT (#180). Node does not say who sent a signal, so this
 * records the next best thing, while the sender may still be alive: the
 * server's own process group and parent, and every process on the machine
 * with its parent, group and age. A process seconds old in that list, or a
 * parent that is gone, names the sender.
 *
 * Diagnostics only. Nitro's own handler still runs and still shuts the server
 * down; nothing here retries, restarts or swallows the signal. Where nothing
 * else listens — Nitro's shutdown turned off — the signal is re-raised, since
 * a listener alone would otherwise keep Node from exiting on it. The checks
 * print the server's stderr when it exits under them, so the report reaches
 * the failing run's log without further wiring.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeSync } from 'node:fs';

// The two Nitro shuts down on (`NITRO_SHUTDOWN_SIGNALS`' default).
const signals = ['SIGTERM', 'SIGINT'] as const;

function processGroup(): string {
  try {
    // Field 5 of /proc/<pid>/stat, counted after the parenthesised name,
    // which may itself contain spaces.
    const stat = readFileSync('/proc/self/stat', 'utf8');
    return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[2] ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function processes(): string {
  if (process.platform === 'win32') return '(no process list on Windows)';
  try {
    return execFileSync(
      'ps',
      ['-eo', 'pid,ppid,pgid,etimes,args', '--sort=etimes'],
      { encoding: 'utf8', timeout: 2000, maxBuffer: 4 * 1024 * 1024 }
    )
      .split('\n')
      .map((line) => line.slice(0, 240))
      .join('\n');
  } catch (error) {
    return `(ps failed: ${String(error)})`;
  }
}

for (const signal of signals) {
  process.on(signal, function report() {
    const details = {
      signal,
      at: new Date().toISOString(),
      pid: process.pid,
      pgid: processGroup(),
      ppid: process.ppid,
      parentAlive: alive(process.ppid),
      uptimeSeconds: Math.round(process.uptime())
    };
    // Synchronous: Nitro's handler, registered beside this one, starts
    // closing the server at once, and an async write could be lost with it.
    writeSync(
      2,
      `DUXT_SERVER_SIGNAL ${JSON.stringify(details)}\n` +
        `DUXT_SERVER_SIGNAL processes, newest first:\n${processes()}\n`
    );

    if (process.listenerCount(signal) === 1) {
      process.off(signal, report);
      process.kill(process.pid, signal);
    }
  });
}
