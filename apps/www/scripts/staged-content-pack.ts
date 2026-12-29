import { execFile } from 'node:child_process';
import { readFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { ensureFullHistory } from './full-history.ts';

const execFileAsync = promisify(execFile);

/** Node flags for `duxt content pack`. A promotion into `main` packs every
 * edition, and that exceeds Node's default heap of 4 GiB. */
export const packNodeOptions = ['--max-old-space-size=8192'];

export function startContentPack(
  site: string,
  directory: string,
  env = process.env,
  timeout = 300_000
) {
  ensureFullHistory();
  const controller = new AbortController();
  const result = execFileAsync(
    process.execPath,
    [
      ...packNodeOptions,
      join(site, '../../packages/duxt/bin/duxt.mjs'),
      'content',
      'pack',
      '--publish',
      directory,
      '--expect',
      join(site, '.output/duxt-content-compat.json')
    ],
    {
      cwd: site,
      env,
      encoding: 'utf8',
      timeout,
      maxBuffer: 32 * 1024 * 1024,
      signal: controller.signal
    }
  );
  const closed = new Promise<void>((done) => {
    result.child.once('close', () => done());
  });
  return {
    result,
    async stop() {
      controller.abort();
      await closed;
    }
  };
}

/** Prepare a real bundle while checks still read the built image. Move the
 * pointer last so the running server only sees a complete bundle. */
export function stageContentPack(
  site: string,
  directory: string,
  env = process.env,
  timeout?: number
) {
  const staging = join(directory, 'pending');
  const { result, stop } = startContentPack(site, staging, env, timeout);
  // A failure is reported by publish even if the child exits before it is awaited.
  void result.catch(() => {});
  return {
    async publish() {
      await result;
      const pointer = join(staging, 'current');
      const id = (await readFile(pointer, 'utf8')).trim();
      await rename(join(staging, id), join(directory, id));
      await rename(pointer, join(directory, 'current'));
    },
    stop
  };
}
