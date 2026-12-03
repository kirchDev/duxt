import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const probe = new URL('../scripts/server-signal-probe.ts', import.meta.url)
  .href;

// A stand-in for the built server: announces itself, then idles. With
// `handled`, it answers SIGTERM the way Nitro's shutdown does — exit code 0.
function run(handled: boolean) {
  const body = `
    ${handled ? "process.on('SIGTERM', () => process.exit(0));" : ''}
    setInterval(() => {}, 1000);
    console.log('ready');
  `;
  const child = spawn(
    process.execPath,
    ['--import', probe, '--input-type=module', '--eval', body],
    { cwd: fileURLToPath(new URL('..', import.meta.url)) }
  );
  let stderr = '';
  child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));

  const exit = new Promise<{ code: number | null; signal: string | null }>(
    (resolve) => child.once('exit', (code, signal) => resolve({ code, signal }))
  );
  const ready = new Promise<void>((resolve) =>
    child.stdout.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('ready')) resolve();
    })
  );

  return { child, exit, ready, stderr: () => stderr };
}

describe('server signal probe (#180)', () => {
  it('names the signal, the process group and the processes running', async () => {
    const server = run(true);
    await server.ready;
    server.child.kill('SIGTERM');

    expect(await server.exit).toEqual({ code: 0, signal: null });
    const line = /^DUXT_SERVER_SIGNAL (\{.*\})$/m.exec(server.stderr());
    expect(line, server.stderr()).not.toBeNull();
    expect(JSON.parse(line![1]!)).toMatchObject({
      signal: 'SIGTERM',
      pid: server.child.pid,
      ppid: process.pid,
      parentAlive: true
    });
    if (process.platform !== 'win32')
      expect(server.stderr()).toMatch(
        new RegExp(`^\\s*${server.child.pid}\\s+${process.pid}\\s`, 'm')
      );
  });

  it('still ends a process nothing else shuts down on the signal', async () => {
    const server = run(false);
    await server.ready;
    server.child.kill('SIGTERM');

    expect(await server.exit).toEqual({ code: null, signal: 'SIGTERM' });
    expect(server.stderr()).toContain('DUXT_SERVER_SIGNAL');
  });
});
