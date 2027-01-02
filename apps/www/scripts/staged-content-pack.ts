import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { copyFile, cp, readFile, rename } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { promisify } from 'node:util';
import { ensureFullHistory } from './full-history.ts';

const execFileAsync = promisify(execFile);

/** Node flags for `duxt content pack`. A promotion into `main` packs every
 * edition, and that exceeds Node's default heap of 4 GiB. */
export const packNodeOptions = ['--max-old-space-size=8192'];

/** What the wiki fixture wrote down with `DUXT_WIKI_TRACK_PARSE`: every file
 * that Content had no row of, named from the folder of the fixture. */
export const parsedFiles = (log: string) =>
  readFileSync(log, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((file) => relative(dirname(log), file));

/** The same without the downloads. Their branches move on while CI runs. */
export const parsedLocalFiles = (log: string) =>
  parsedFiles(log).filter((file) => !file.includes('.data/content/'));

/** Only the pages of the fixture, which have no date from Git. Another page is
 * parsed again when an earlier run left it there with a date that has changed. */
export const parsedFixturePages = (log: string) =>
  parsedFiles(log).filter((file) => file.startsWith('docs/'));

export function startContentPack(
  site: string,
  directory: string,
  env = process.env,
  timeout = 300_000,
  // An early CI pack checks the same manifest when the image arrives.
  expect: string | null = join(site, '.output/duxt-content-compat.json')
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
      ...(expect === null ? [] : ['--expect', expect])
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
function stage(
  directory: string,
  prepare: (staging: string) => {
    result: Promise<unknown>;
    stop?: () => Promise<void>;
  },
  unchanged = false
) {
  const staging = mkdtempSync(join(directory, 'pending-'));
  const { result, stop } = prepare(staging);
  // A failure is reported by publish even if the child exits before it is awaited.
  void result.catch(() => {});
  return {
    /** The sources have been read and may change. */
    packed: result,
    async publish() {
      await result;
      const pointer = join(staging, 'current');
      const id = (await readFile(pointer, 'utf8')).trim();
      if (unchanged) {
        // The warm CLI checked the existing directory byte for byte. It
        // returned just its new pointer and parse log to this runner.
        if (id !== (await readFile(join(directory, 'current'), 'utf8')).trim())
          throw new Error('The prepared wiki bundle changed.');
      } else await rename(join(staging, id), join(directory, id));
      await rename(pointer, join(directory, 'current'));
    },
    async stop() {
      await stop?.();
    }
  };
}

export function stageContentPack(
  site: string,
  directory: string,
  env = process.env,
  timeout?: number
) {
  const given = env.CI_PREPARED_PACK;
  if (given)
    return stage(
      directory,
      (staging) => ({
        result: (async () => {
          if (env.DUXT_WIKI_TRACK_PARSE)
            await copyFile(
              join(given, 'parsed.log'),
              join(site, 'fixtures/wiki-fixture/parsed.log')
            );
          await cp(join(given, 'bundle'), staging, { recursive: true });
        })()
      }),
      env.CI_CHECK_PART === 'unchanged'
    );
  return stage(directory, (staging) =>
    startContentPack(site, staging, env, timeout)
  );
}

/** Whether a bundle has the editions and the schema this site was built with. */
function fits(site: string, bundle: string) {
  const id = readFileSync(join(bundle, 'current'), 'utf8').trim();
  const [packed, built] = [
    join(bundle, id, 'bundle.json'),
    join(site, '.output/duxt-content-compat.json')
  ].map((file) => JSON.parse(readFileSync(file, 'utf8')).compatHash);
  return packed === built;
}

/**
 * The bundle of the content as it was built.
 *
 * `CI_PACK_BUNDLE` names the one `Build (pack)` has made: on a machine of its
 * own, and without a parsed page to start from. Anywhere else it is packed here,
 * and so it is when a release came out between the two builds.
 */
export function stageBuiltContent(
  site: string,
  directory: string,
  env = process.env,
  timeout?: number
) {
  const given = env.CI_PACK_BUNDLE;
  if (given && fits(site, given))
    return stage(directory, (staging) => ({
      result: cp(given, staging, { recursive: true })
    }));
  if (env.CI_PREPARED_PACK)
    throw new Error(
      'The prepared change requires its matching original bundle.'
    );
  if (given) console.log('The given bundle has other editions than the site.');
  return stageContentPack(site, directory, env, timeout);
}

/** The bundle of the content as it was built, and the one after `change`. */
export function stageChangedContent(
  site: string,
  directory: string,
  change: () => void | Promise<void>,
  env = process.env,
  timeout?: number
) {
  const built = stageBuiltContent(site, directory, env, timeout);
  const changed = built.packed.then(async () => {
    await change();
    return stageContentPack(site, directory, env, timeout);
  });
  void changed.catch(() => {});
  return {
    publishBuilt: built.publish,
    async publishChanged() {
      await (await changed).publish();
    },
    /** Afterwards nothing reads or changes the sources any more. */
    async stop() {
      await built.stop();
      const pack = await changed.catch(() => undefined);
      await pack?.stop();
    }
  };
}
