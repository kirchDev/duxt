#!/usr/bin/env node

import { readdirSync, readFileSync } from 'node:fs';
import { writeManifest } from '../../../scripts/ci-manifest.ts';
import { join, relative } from 'node:path';

function files(root: string) {
  const paths = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => {
      const path = relative(root, join(entry.parentPath, entry.name));
      if (!entry.isFile()) throw new Error(`Unsupported output entry: ${path}`);
      return path;
    });
  if (!paths.length) throw new Error(`No output files in ${root}`);
  return new Set(paths);
}

const [, , before, after] = process.argv;
if (!before || !after) {
  throw new Error('Provide two complete deploy output directories');
}

if (before === '--manifest') {
  writeManifest(
    files(after)
      .values()
      .map((path) => [path, readFileSync(join(after, path))] as const)
  );
  process.exit(0);
}

const original = files(before);
const rebuilt = files(after);
const paths = [...new Set([...original, ...rebuilt])].sort();
let differences = 0;
for (const path of paths) {
  let change: string;
  if (!original.has(path)) change = 'added';
  else if (!rebuilt.has(path)) change = 'missing';
  else if (
    !readFileSync(join(before, path)).equals(readFileSync(join(after, path)))
  )
    change = 'changed';
  else continue;

  if (differences < 30) console.error(`${change}: ${path}`);
  differences++;
}

if (differences) {
  console.error(`${differences} of ${paths.length} output files differ`);
  process.exitCode = 1;
} else {
  console.log(`${paths.length} identical files`);
}
