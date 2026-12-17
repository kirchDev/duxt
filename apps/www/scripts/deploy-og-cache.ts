#!/usr/bin/env node

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { join } from 'node:path';

type Entry = {
  key: string;
  path: string;
  expiresAt: number;
  createdAt: number;
};

const stamp = '.duxt-fingerprint';
const imagePath = /^\/_og\/s\/o_[0-9a-f]{16}\.(?:png|jpe?g|webp)$/;
const cacheKey = /^[0-9a-f]{16}\.(?:png|jpe?g|webp)$/;

function entryIsValid(entry: Entry) {
  return (
    cacheKey.test(entry.key) &&
    imagePath.test(entry.path) &&
    Number.isFinite(entry.createdAt) &&
    Number.isFinite(entry.expiresAt) &&
    entry.expiresAt > entry.createdAt
  );
}

/**
 * The row of every image the site holds: the last one witnessed for its path.
 * A witness carried from one generation to the next also names images the
 * site has dropped, and names a kept image once per generation.
 */
function heldImages(output: string, witness: string) {
  const witnessed = new Map(
    readFileSync(witness, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Entry)
      .filter(entryIsValid)
      .map((entry) => [entry.path, entry] as const)
  );

  const held: Entry[] = [];
  const imageDir = '/_og/s/';
  for (const name of readdirSync(join(output, imageDir)).sort()) {
    const path = imageDir + name;
    if (!imagePath.test(path)) continue;
    const entry = witnessed.get(path);
    if (!entry) throw new Error(`OG cache has an unwitnessed image: ${path}`);
    held.push(entry);
  }
  return held;
}

function liveImages(held: Entry[]) {
  const live = new Map<string, Entry>();
  for (const entry of held)
    if (entry.expiresAt > Date.now()) live.set(entry.key, entry);
  if (!live.size) throw new Error('No live OG images found for the cache');
  return live;
}

function prune(root: string, keys: Set<string>) {
  const dir = join(root, '.cache/og-image');
  if (!readFileSync(join(dir, stamp), 'utf8').trim())
    throw new Error('The OG cache is missing its renderer fingerprint');
  for (const key of keys) {
    if (!existsSync(join(dir, key)))
      throw new Error(`Missing live OG cache entry: ${key}`);
  }
  for (const name of readdirSync(dir)) {
    if (!name.startsWith('.') && !keys.has(name)) rmSync(join(dir, name));
  }
}

const [, , root, witness, publicDir, destination] = process.argv;
if (!root || !witness)
  throw new Error('Provide the built site and its OG witness');
const held = heldImages(publicDir || join(root, '.output/public'), witness);
const live = liveImages(held);
const keys = new Set(live.keys());
if (destination) {
  const cache = join(root, '.cache/og-image');
  mkdirSync(destination);
  for (const key of [stamp, ...keys])
    copyFileSync(join(cache, key), join(destination, key));
  writeFileSync(
    join(destination, 'witness.jsonl'),
    [...live.values()].map((entry) => JSON.stringify(entry)).join('\n') + '\n'
  );
} else {
  prune(root, keys);
  // The next generation starts from this witness and adds its own rows.
  writeFileSync(
    witness,
    held.map((entry) => JSON.stringify(entry)).join('\n') + '\n'
  );
}
