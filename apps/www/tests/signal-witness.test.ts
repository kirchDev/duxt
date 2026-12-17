import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const witness = fileURLToPath(
  new URL('../scripts/signal-witness.py', import.meta.url)
);
const runs =
  process.platform === 'linux' &&
  spawnSync('python3', ['-c', 'import signal; signal.sigwaitinfo'], {
    stdio: 'ignore'
  }).status === 0;

// Stands in for the built server: prints its pid, then idles. `graceful`
// answers SIGTERM the way Nitro's shutdown does: a line, then exit code 0.
const server = (graceful: boolean) => `
  ${graceful ? "process.on('SIGTERM', () => { console.log('graceful'); process.exit(0); });" : ''}
  setInterval(() => {}, 1000);
  console.log('ready ' + process.pid);
`;

// Never in a report: the witness names processes, never their command lines.
const TOKEN = 'unrelated-argv-token-180';

const started: ChildProcess[] = [];
afterEach(() => {
  for (const child of started.splice(0))
    if (child.exitCode === null && child.signalCode === null)
      child.kill('SIGKILL');
});

function run(graceful: boolean, closedStderr = false) {
  const child = closedStderr
    ? spawn(
        'python3',
        [
          '-c',
          'import os, sys; os.close(2); os.execv(sys.executable, [sys.executable, *sys.argv[1:]])',
          witness,
          process.execPath,
          '-e',
          server(graceful)
        ],
        { stdio: ['ignore', 'pipe', 'pipe'] }
      )
    : spawn('python3', [witness, process.execPath, '-e', server(graceful)], {
        stdio: ['ignore', 'pipe', 'pipe']
      });
  started.push(child);
  let stdout = '';
  let stderr = '';
  child.stderr!.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
  const ready = new Promise<number>((resolve) =>
    child.stdout!.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
      const match = /ready (\d+)/.exec(stdout);
      if (match) resolve(Number(match[1]));
    })
  );
  const exit = new Promise<{ code: number | null; signal: string | null }>(
    (resolve) => child.once('exit', (code, signal) => resolve({ code, signal }))
  );
  return { child, ready, exit, stdout: () => stdout, stderr: () => stderr };
}

// A process that sends SIGTERM to `target` when told to, and idles until then.
function sender(target: number) {
  const child = spawn(
    process.execPath,
    [
      '-e',
      "process.on('message', () => { process.kill(Number(process.argv[1]), 'SIGTERM'); process.disconnect(); }); setInterval(() => {}, 1000);",
      String(target),
      TOKEN
    ],
    { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] }
  );
  started.push(child);
  return child;
}

const report = (stderr: string) => {
  const line = /^DUXT_SERVER_SIGNAL (\{.*\})$/m.exec(stderr);
  expect(line, stderr).not.toBeNull();
  return JSON.parse(line![1]!);
};

describe.runIf(runs)('signal witness (#180)', () => {
  it.each([
    ['the witness', 0],
    ['the witness', 1],
    ['the server', 0],
    ['the server', 1]
  ] as const)(
    'names the sender that signalled %s, not another live candidate (%i)',
    async (target, which) => {
      const witnessed = run(true);
      const server = await witnessed.ready;
      const aim = target === 'the server' ? server : witnessed.child.pid!;
      const candidates = [sender(aim), sender(aim)];
      candidates[which]!.send('go');

      expect(await witnessed.exit).toEqual({ code: 0, signal: null });
      expect(witnessed.stdout()).toContain('graceful');
      const line = report(witnessed.stderr());
      expect(line).toMatchObject({
        receiver: target === 'the server' ? 'server' : 'witness',
        serverTraced: true,
        signal: 'SIGTERM',
        code: 'SI_USER',
        sender: { pid: candidates[which]!.pid },
        senderIsCheck: false
      });
      expect(line.sender.pid).not.toBe(candidates[1 - which]!.pid);
      expect(line.senderAncestry[0]).toMatchObject({
        pid: candidates[which]!.pid,
        name: expect.stringMatching(/node/)
      });
      expect(witnessed.stderr()).not.toContain(TOKEN);
    }
  );

  it('marks the check itself as the sender of its own stop', async () => {
    const witnessed = run(true);
    await witnessed.ready;
    witnessed.child.kill('SIGTERM');

    expect(await witnessed.exit).toEqual({ code: 0, signal: null });
    expect(report(witnessed.stderr())).toMatchObject({
      sender: { pid: process.pid },
      senderIsCheck: true
    });
  });

  it('keeps the graceful shutdown when stderr is closed', async () => {
    const witnessed = run(true, true);
    await witnessed.ready;
    witnessed.child.kill('SIGTERM');

    expect(await witnessed.exit).toEqual({ code: 0, signal: null });
    expect(witnessed.stdout()).toContain('graceful');
  });

  it('keeps a stopped server stopped until SIGCONT', async () => {
    const ticking = `
      setInterval(() => console.log('tick'), 50);
      console.log('ready ' + process.pid);
    `;
    const child = spawn('python3', [witness, process.execPath, '-e', ticking], {
      stdio: ['ignore', 'pipe', 'pipe']
    });
    started.push(child);
    let ticks = 0;
    const ready = new Promise<number>((resolve) =>
      child.stdout!.on('data', (chunk: Buffer) => {
        const text = chunk.toString();
        ticks += text.split('tick').length - 1;
        const match = /ready (\d+)/.exec(text);
        if (match) resolve(Number(match[1]));
      })
    );
    const pause = (ms: number) =>
      new Promise((resolve) => setTimeout(resolve, ms));
    const server = await ready;
    await pause(200);
    expect(ticks).toBeGreaterThan(0);

    process.kill(server, 'SIGSTOP');
    await pause(200);
    const stopped = ticks;
    await pause(600);
    expect(ticks, 'a stopped server runs no timers').toBe(stopped);

    process.kill(server, 'SIGCONT');
    await pause(400);
    expect(ticks, 'SIGCONT resumes it').toBeGreaterThan(stopped);
    expect(child.exitCode).toBeNull();
  });

  it('dies of the signal where the server has no handler for it', async () => {
    const witnessed = run(false);
    await witnessed.ready;
    witnessed.child.kill('SIGTERM');

    expect(await witnessed.exit).toEqual({ code: null, signal: 'SIGTERM' });
  });

  it('mirrors a server killed outright as SIGKILL, not as an exit code', async () => {
    const witnessed = run(true);
    const server = await witnessed.ready;
    process.kill(server, 'SIGKILL');

    expect(await witnessed.exit).toEqual({ code: null, signal: 'SIGKILL' });
  });

  it('takes the server down with it when it is killed outright', async () => {
    const witnessed = run(true);
    const pid = await witnessed.ready;
    witnessed.child.kill('SIGKILL');
    await witnessed.exit;

    const deadline = Date.now() + 5000;
    const alive = () => {
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        return false;
      }
    };
    while (alive() && Date.now() < deadline)
      await new Promise((resolve) => setTimeout(resolve, 50));
    expect(alive()).toBe(false);
  });
});
