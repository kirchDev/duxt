#!/usr/bin/env node

import { createHash } from 'node:crypto';
import {
  constants,
  closeSync,
  openSync,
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
  cacheSha256?: string;
};

const stamp = '.duxt-fingerprint';
const imagePath = /^\/_og\/s\/o_[0-9a-f]{16}\.(?:png|jpe?g|webp)$/;
const cacheKey = /^[0-9a-f]{16}\.(?:png|jpe?g|webp)$/;

function entryIsValid(entry: Entry) {
  return (
    typeof entry.key === 'string' &&
    typeof entry.path === 'string' &&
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

// The PNG already travels with the page. Omit its base64 copy only when
// the image and the witness reproduce the complete cache entry byte for byte.
function cacheBytes(output: string, { path, expiresAt, createdAt }: Entry) {
  const fd = openSync(
    join(output, path),
    constants.O_RDONLY | constants.O_NOFOLLOW
  );
  try {
    const data = readFileSync(fd, 'base64');
    return Buffer.from(JSON.stringify({ data, expiresAt, createdAt }));
  } finally {
    closeSync(fd);
  }
}

function digest(bytes: Buffer) {
  return createHash('sha256').update(bytes).digest('hex');
}

function prune(root: string, output: string, live: Map<string, Entry>) {
  const dir = join(root, '.cache/og-image');
  if (!readFileSync(join(dir, stamp), 'utf8').trim())
    throw new Error('The OG cache is missing its renderer fingerprint');
  for (const [key, entry] of live) {
    if (entry.cacheSha256 !== undefined) {
      const bytes = cacheBytes(output, entry);
      if (digest(bytes) !== entry.cacheSha256)
        throw new Error(`OG cache digest mismatch: ${key}`);
      // A restore may already contain an older file at this key.
      rmSync(join(dir, key), { force: true });
      writeFileSync(join(dir, key), bytes, { flag: 'wx' });
    }
    if (!existsSync(join(dir, key)))
      throw new Error(`Missing live OG cache entry: ${key}`);
  }
  for (const name of readdirSync(dir)) {
    if (!name.startsWith('.') && !live.has(name)) rmSync(join(dir, name));
  }
}

const [, , root, witness, publicDir, destination] = process.argv;
if (!root || !witness)
  throw new Error('Provide the built site and its OG witness');
const output = publicDir || join(root, '.output/public');
const held = heldImages(output, witness);
const live = liveImages(held);
if (destination) {
  const cache = join(root, '.cache/og-image');
  mkdirSync(destination);
  copyFileSync(join(cache, stamp), join(destination, stamp));
  for (const [key, entry] of live) {
    const original = readFileSync(join(cache, key));
    if (original.equals(cacheBytes(output, entry))) {
      entry.cacheSha256 = digest(original);
    } else {
      // Preserve other cache formats and post-processed images verbatim.
      delete entry.cacheSha256;
      writeFileSync(join(destination, key), original, { flag: 'wx' });
    }
  }
  writeFileSync(
    join(destination, 'witness.jsonl'),
    [...live.values()].map((entry) => JSON.stringify(entry)).join('\n') + '\n'
  );
} else {
  prune(root, output, live);
  for (const entry of held) delete entry.cacheSha256;
  // The next generation starts from this witness and adds its own rows.
  writeFileSync(
    witness,
    held.map((entry) => JSON.stringify(entry)).join('\n') + '\n'
  );
}
