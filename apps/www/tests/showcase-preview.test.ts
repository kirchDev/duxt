import { expect, it } from 'vitest';
import { captureWidth, readCapture } from '../showcase/preview.ts';

it('rejects a screenshot unless its PNG header has the agreed 16:9 dimensions', () => {
  const png = Buffer.alloc(33);
  Buffer.from('89504e470d0a1a0a0000000d4948445200000500000002d0', 'hex').copy(
    png
  );
  expect(captureWidth).toBe(1280);
  expect(() => readCapture(png)).not.toThrow();
  png.writeUInt32BE(721, 20);
  expect(() => readCapture(png)).toThrow('1280 × 720');
});
