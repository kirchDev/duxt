/**
 * The built `www` server, started for a check and stopped after it.
 *
 * Six checks run against `apps/www/.output/server/index.mjs`, and each used to spawn
 * it, collect its stderr, wait for it and kill it on its own — two different
 * ways of waiting between them, and only two of the six waiting for the right
 * thing.
 *
 * TWO WAYS TO KNOW IT IS UP, and the difference is real:
 *
 *  - with an `origin`, the server is bound to that address and the wait is for
 *    Nitro's own `Listening on <origin>` line. It prints that only after its
 *    listen callback succeeds, so a server that failed to bind never satisfies
 *    it — whereas polling the port accepts whatever else is listening there and
 *    then reports on somebody else's server;
 *  - without one, the port is polled. That is what the checks that address the
 *    server as `localhost` do, and binding them to `127.0.0.1` instead would
 *    move them off an address `localhost` may resolve past.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const witnessScript = join(
  dirname(fileURLToPath(import.meta.url)),
  'signal-witness.py'
);

/**
 * The command that starts the server: through `signal-witness.py` where it can
 * run — Linux with a `python3` whose `signal` module has `sigwaitinfo` — so an
 * unexpected shutdown names the process that signalled it (#180). Anywhere else
 * the server starts directly, as it always did, and reports nothing.
 */
let witnessRuns: boolean | undefined;
function command(witness: boolean, entry: string): [string, string[]] {
  const node: [string, string[]] = [process.execPath, [entry]];
  if (!witness || process.platform !== 'linux') return node;
  witnessRuns ??=
    spawnSync(
      'python3',
      ['-c', 'import signal; signal.sigwaitinfo; signal.pthread_sigmask'],
      { stdio: 'ignore', timeout: 5000 }
    ).status === 0;
  return witnessRuns
    ? ['python3', [witnessScript, process.execPath, entry]]
    : node;
}

export interface BuiltServerOptions {
  port: number;
  app?: 'www' | 'demo';
  /** Bind to this origin and wait for Nitro to announce it. See above. */
  origin?: string;
  /** Extra environment for the server, on top of the port (and host). */
  env?: NodeJS.ProcessEnv;
  /** How long the announcement may take, in milliseconds. */
  timeout?: number;
  /**
   * Start through `signal-witness.py` where it can run (default). `false` makes
   * `child` the server itself, for a caller that reads its `/proc` entry.
   */
  witness?: boolean;
}

export interface BuiltServer {
  child: ChildProcess;
  /** Everything the server wrote to stderr so far, for a failure report. */
  stderr(): string;
  /** Resolves once the server answers — see the two ways above. */
  ready(): Promise<void>;
  /**
   * Rejects the moment the server dies or fails to spawn. Race work against it
   * so a crash mid-check is reported as a crash rather than as a fetch error.
   */
  exited: Promise<never>;
  /** SIGTERM, then SIGKILL a second later if it is still there. */
  stop(): Promise<void>;
}

/**
 * Await this after anything that blocked the process (`spawnSync`) while a
 * server started here sat idle.
 *
 * The server closes an idle connection after its keep-alive timeout, and a
 * blocked process cannot notice. The next `fetch` would be written to that
 * connection and fail as `other side closed`. One turn of the event loop lets
 * the HTTP client see what was closed and open a new connection instead.
 */
export const afterBlocking = () =>
  new Promise<void>((resolve) => setImmediate(resolve));

export function startBuiltServer({
  port,
  app = 'www',
  origin,
  env = {},
  timeout = 30_000,
  witness = true
}: BuiltServerOptions): BuiltServer {
  // Content restores collection dumps on first use. Two checks sharing the
  // runtime SQLite file can interleave table restoration and serve false 404s.
  //
  // In memory where the machine has it. Content restores a dump one INSERT at a
  // time, each its own commit, so on a disk every row waits for an fsync: the
  // first request to a docs page restores every version's collection and took
  // over 20 seconds on a disk against under 2 in memory — longer than the
  // 30-second budget the checks give a first response, once the page itself is
  // rendered too. What is measured here is the site, not the disk.
  const databaseRoot = mkdtempSync(
    join(existsSync('/dev/shm') ? '/dev/shm' : tmpdir(), 'duxt-built-server-')
  );
  const bound = origin
    ? {
        HOST: '127.0.0.1',
        NITRO_HOST: '127.0.0.1',
        NITRO_UNIX_SOCKET: '',
        NITRO_SSL_CERT: '',
        NITRO_SSL_KEY: ''
      }
    : {};

  const adapter = env.DUXT_CONTENT_ADAPTER ?? process.env.DUXT_CONTENT_ADAPTER;
  const databaseUrl =
    env.NUXT_CONTENT_DATABASE_URL ??
    process.env.NUXT_CONTENT_DATABASE_URL ??
    env.DUXT_CONTENT_DATABASE_URL ??
    process.env.DUXT_CONTENT_DATABASE_URL;
  const localLibsql =
    adapter === 'libsql' && (!databaseUrl || databaseUrl.startsWith('file:'));

  const entry = fileURLToPath(
    new URL(`../../${app}/.output/server/index.mjs`, import.meta.url)
  );
  const [executable, args] = command(witness, entry);
  const child = spawn(executable, args, {
    env: {
      ...process.env,
      PORT: String(port),
      NITRO_PORT: String(port),
      ...bound,
      ...env,
      NUXT_CONTENT_DATABASE_FILENAME: join(databaseRoot, 'content.sqlite'),
      ...(localLibsql
        ? {
            NUXT_CONTENT_DATABASE_URL: `file:${join(databaseRoot, 'content.db')}`
          }
        : {})
    },
    // stdout is only read while waiting for the announcement. Piped and never
    // drained, it would fill and stall the server, so without one it is dropped.
    stdio: ['ignore', origin ? 'pipe' : 'ignore', 'pipe']
  });

  let stderr = '';
  child.stderr?.on('data', (chunk: Buffer) => (stderr += chunk.toString()));

  const exited = new Promise<never>((_resolve, reject) => {
    child.once('error', (error) =>
      reject(new Error(`server spawn failed: ${error.message}`))
    );
    child.once('exit', (code, signal) =>
      reject(
        new Error(`server exited prematurely (code ${code}, signal ${signal})`)
      )
    );
  });
  // Handled here so a check that never races it does not die of an unhandled
  // rejection when `stop()` ends the process on purpose.
  exited.catch(() => {});

  return {
    child,
    stderr: () => stderr,
    exited,
    ready: () => (origin ? announced(child, origin, timeout) : answering(port)),
    stop: async () => {
      await stop(child);
      rmSync(databaseRoot, { recursive: true, force: true });
    }
  };
}

function announced(
  child: ChildProcess,
  origin: string,
  timeout: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    let stdout = '';

    const timer = setTimeout(() => {
      child.stdout?.off('data', onData);
      reject(
        new Error(
          `server startup timed out after ${timeout}ms at ${origin}. Run \`pnpm build:app\` first.`
        )
      );
    }, timeout);

    function onData(chunk: Buffer) {
      stdout = (stdout + chunk.toString()).slice(-4096);

      if (stdout.split(/\r?\n/).includes(`Listening on ${origin}`)) {
        clearTimeout(timer);
        // Keep draining after readiness; later Content/log output must not
        // fill the pipe and stall a long-running check.
        child.stdout?.on('data', () => {});
        child.stdout?.off('data', onData);
        resolve();
      }
    }

    child.once('exit', () => clearTimeout(timer));
    child.once('error', () => clearTimeout(timer));
    child.stdout?.on('data', onData);
  });
}

async function answering(port: number): Promise<void> {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      await fetch(`http://localhost:${port}/`);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  throw new Error(
    `the built server did not answer on port ${port}. Run \`pnpm build:app\` first.`
  );
}

function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const kill = setTimeout(() => child.kill('SIGKILL'), 1000);

    child.once('exit', () => {
      clearTimeout(kill);
      resolve();
    });

    child.kill('SIGTERM');
  });
}
