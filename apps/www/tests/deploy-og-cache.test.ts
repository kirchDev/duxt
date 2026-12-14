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
