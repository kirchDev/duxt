import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// A fixture's absolute path can be embedded in the bundle. Give the
// isolated CI runners the same directory name, as in the two local builds.
// Exclusive creation prevents reusing or cleaning up an existing directory.
export function fixtureRoot(name: string) {
  const { RUNNER_TEMP, CI_CHECK_PART } = process.env;
  if (!RUNNER_TEMP || !CI_CHECK_PART)
    return mkdtempSync(join(tmpdir(), name + '-'));
  const root = join(RUNNER_TEMP, name);
  mkdirSync(root, { mode: 0o700 });
  return root;
}

// Compare the same file sets as the local checks. Encode paths so a newline
// in a file name cannot change the structure of the line-oriented diff.
export function writeManifest(files: Iterable<readonly [string, Buffer]>) {
  const { RUNNER_TEMP, CI_CHECK_PART } = process.env;
  if (!RUNNER_TEMP || !CI_CHECK_PART || !/^[a-z]+$/.test(CI_CHECK_PART))
    throw new Error('Missing CI comparison destination');
  const lines = Array.from(files, ([path, bytes]) =>
    JSON.stringify([path, createHash('sha256').update(bytes).digest('hex')])
  );
  if (!lines.length) throw new Error('Empty build output');
  writeFileSync(
    join(RUNNER_TEMP, `${CI_CHECK_PART}.txt`),
    lines.sort().join('\n') + '\n'
  );
}
