import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  closeSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { readRegularFile, readShared } from '../build/prerender/files';

const root = mkdtempSync(join(tmpdir(), 'duxt-prerender-files-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const file = (name: string, bytes: Buffer) => {
  writeFileSync(join(root, name), bytes);
  return join(root, name);
};

it('reads every size of file into the shared buffer and only its own bytes', () => {
  // The buffer starts at 1 MiB, so the sizes fill it, pass it and go back.
  for (const size of [0, 7, 1 << 20, (1 << 20) + 1, 5 << 20, 12, 0]) {
    const bytes = randomBytes(size);
    const path = file(`${size}.bin`, bytes);
    expect(readShared(path).equals(bytes)).toBe(true);
    expect(readRegularFile(path, readShared)?.equals(bytes)).toBe(true);
  }
});

it('writes the next file over the bytes of the last one', () => {
  const first = readShared(file('first', Buffer.from('first')));
  expect(String(first)).toBe('first');
  readRegularFile(file('second', Buffer.from('other')), readShared);
  expect(String(first)).toBe('other');
  const kept = readRegularFile(join(root, 'first'))!;
  readRegularFile(join(root, 'second'));
  expect(String(kept)).toBe('first');
});

it('leaves no file open', () => {
  const path = file('open', Buffer.from('x'));
  const probe = () => {
    const fd = openSync(path, 'r');
    closeSync(fd);
    return fd;
  };
  const free = probe();
  for (let index = 0; index < 20; index++) {
    readShared(path);
    readRegularFile(path, readShared);
  }
  expect(() => readShared(root)).toThrow(/EISDIR/);
  expect(probe()).toBe(free);
});

it('reads only a regular file, and none as nothing', () => {
  mkdirSync(join(root, 'directory'));
  symlinkSync(file('target', Buffer.from('x')), join(root, 'link'));
  execFileSync('mkfifo', [join(root, 'pipe')]);
  for (const name of ['directory', 'link', 'pipe', 'absent'])
    expect(readRegularFile(join(root, name), readShared)).toBeUndefined();
  expect(() => readShared(join(root, 'absent'))).toThrow(/ENOENT/);
});
