import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const script = fileURLToPath(
  new URL('../scripts/deploy-og-cache.ts', import.meta.url)
);

it('retains the live image cache entries with their original expiry', () => {
  const root = mkdtempSync(join(tmpdir(), 'deploy-og-cache-'));
  try {
    const images = join(root, '.output/public/_og/s');
    const cache = join(root, '.cache/og-image');
    mkdirSync(images, { recursive: true });
    mkdirSync(cache, { recursive: true });
    writeFileSync(join(images, 'o_1111111111111111.png'), 'image one');
    writeFileSync(join(cache, '.duxt-fingerprint'), 'abc123\n');
    writeFileSync(join(cache, '9999999999999999.png'), 'obsolete');
    const cacheEntry = {
      key: '1111111111111111.png',
      path: '/_og/s/o_1111111111111111.png',
      expiresAt: 4_000_000_000_000,
      createdAt: 1_000_000_000_000
    };
    const witness = join(root, 'witness.jsonl');
    const stored = {
      data: 'aW1hZ2Ugb25l',
      expiresAt: cacheEntry.expiresAt,
      createdAt: cacheEntry.createdAt
    };
    writeFileSync(join(cache, cacheEntry.key), JSON.stringify(stored));
    writeFileSync(witness, `${JSON.stringify(cacheEntry)}\n`);

    execFileSync(process.execPath, [script, root, witness]);

    expect(readdirSync(cache).sort()).toEqual([
      '.duxt-fingerprint',
      cacheEntry.key
    ]);
    expect(
      JSON.parse(readFileSync(join(cache, cacheEntry.key), 'utf8'))
    ).toEqual(stored);
    expect(readFileSync(join(cache, '.duxt-fingerprint'), 'utf8')).toBe(
      'abc123\n'
    );

    writeFileSync(
      join(images, 'o_2222222222222222.png'),
      'unwitnessed live image'
    );
    expect(() =>
      execFileSync(process.execPath, [script, root, witness], {
        stdio: 'pipe'
      })
    ).toThrow(/unwitnessed/);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

it('leaves one current row in the witness for each image the site holds', () => {
  const root = mkdtempSync(join(tmpdir(), 'deploy-og-cache-'));
  try {
    const images = join(root, '.output/public/_og/s');
    const cache = join(root, '.cache/og-image');
    mkdirSync(images, { recursive: true });
    mkdirSync(cache, { recursive: true });
    writeFileSync(join(cache, '.duxt-fingerprint'), 'abc123\n');
    const row = (id: string, createdAt: number, expiresAt: number) => ({
      key: `${id.repeat(16)}.png`,
      path: `/_og/s/o_${id.repeat(16)}.png`,
      expiresAt,
      createdAt
    });
    const kept = row('1', 2_000_000_000_000, 4_000_000_000_000);
    // Still published by a reused page, though its cache entry ran out.
    const expired = row('2', 1_000_000_000_000, 1_000_000_000_001);
    const dropped = row('3', 1_000_000_000_000, 4_000_000_000_000);
    for (const { key, path } of [kept, expired]) {
      writeFileSync(join(root, '.output/public', path), 'image');
      writeFileSync(join(cache, key), '{}');
    }
    const witness = join(root, 'witness.jsonl');
    // Two earlier generations and this build's shards, one after the other.
    writeFileSync(
      witness,
      [
        { ...kept, createdAt: 1_000_000_000_000 },
        dropped,
        expired,
        dropped,
        expired,
        kept
      ]
        .map((entry) => `${JSON.stringify(entry)}\n`)
        .join('')
    );

    const rows = () =>
      readFileSync(witness, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line));
    execFileSync(process.execPath, [script, root, witness]);
    expect(rows()).toEqual([kept, expired]);
    expect(readdirSync(cache).sort()).toEqual(['.duxt-fingerprint', kept.key]);

    // What the next build starts from still witnesses every image it reuses.
    writeFileSync(join(cache, expired.key), '{}');
    execFileSync(process.execPath, [script, root, witness]);
    expect(rows()).toEqual([kept, expired]);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

it('transfers shared image bytes once and rejects a different assembled image', () => {
  const root = mkdtempSync(join(tmpdir(), 'deploy-og-shard-'));
  try {
    const output = join(root, '.output/public');
    const cache = join(root, '.cache/og-image');
    const stage = join(root, 'staged');
    const witness = join(root, 'witness.jsonl');
    const first = {
      key: 'aaaaaaaaaaaaaaaa.png',
      path: '/_og/s/o_1111111111111111.png',
      createdAt: 1_000_000_000_000,
      expiresAt: 4_000_000_000_000
    };
    const second = {
      ...first,
      key: 'bbbbbbbbbbbbbbbb.png',
      path: '/_og/s/o_2222222222222222.png'
    };
    const bytes = Buffer.from([255, 0, 1, 2]);
    const original = JSON.stringify({
      data: bytes.toString('base64'),
      expiresAt: first.expiresAt,
      createdAt: first.createdAt
    });
    mkdirSync(join(output, '_og/s'), { recursive: true });
    mkdirSync(cache, { recursive: true });
    writeFileSync(join(cache, '.duxt-fingerprint'), 'renderer');
    writeFileSync(join(cache, first.key), original);
    writeFileSync(join(cache, second.key), 'other format');
    writeFileSync(join(output, first.path), bytes);
    writeFileSync(join(output, second.path), 'another image');
    const rows = [first, second]
      .map((entry) => JSON.stringify(entry) + '\n')
      .join('');
    writeFileSync(witness, rows);
    execFileSync(process.execPath, [script, root, witness, output, stage]);
    expect(readdirSync(stage).sort()).toEqual([
      '.duxt-fingerprint',
      second.key,
      'witness.jsonl'
    ]);
    expect(readFileSync(join(stage, second.key), 'utf8')).toBe('other format');

    const compact = join(stage, 'witness.jsonl');
    const assemble = () =>
      execFileSync(process.execPath, [script, root, compact], {
        stdio: 'pipe'
      });
    writeFileSync(join(cache, first.key), 'stale restore');
    writeFileSync(join(output, first.path), 'modified');
    expect(assemble).toThrow(/digest mismatch/);
    expect(readFileSync(join(cache, first.key), 'utf8')).toBe('stale restore');
    writeFileSync(join(output, first.path), bytes);
    assemble();
    expect(readFileSync(join(cache, first.key), 'utf8')).toBe(original);
    expect(readFileSync(compact, 'utf8')).toBe(rows);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
