import { mkdtempSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { convertCapture, readCapture } from '../showcase/preview.ts';

it('accepts a 1920 × 1080 capture and rejects an already scaled screenshot', () => {
  const png = Buffer.alloc(33);
  Buffer.from('89504e470d0a1a0a0000000d494844520000078000000438', 'hex').copy(
    png
  );
  expect(() => readCapture(png)).not.toThrow();
  png.writeUInt32BE(1280, 16);
  png.writeUInt32BE(720, 20);
  expect(() => readCapture(png)).toThrow('1920 × 1080');
});

it('rejects a screenshot input that is not a regular file', () => {
  const directory = mkdtempSync(join(tmpdir(), 'showcase-preview-test-'));
  try {
    expect(() =>
      convertCapture(directory, join(directory, 'preview.webp'))
    ).toThrow('The screenshot must be a regular file.');
  } finally {
    rmdirSync(directory);
  }
});
