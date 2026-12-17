/**
 * Isolate the last operation of a cold OG render. Recover the real pixels
 * outside the timed section and reject any non-identical round trip. The
 * warm control starts with the encoded entry already in memory.
 *
 * node --expose-gc scripts/bench-og-codec.ts apps/www/.output/public/_og/s
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { Resvg } from '@resvg/resvg-js';

const directory = process.argv[2];
if (!directory) throw new Error('Provide a directory of built OG images');
const names = readdirSync(directory)
  .filter((name) => /^o_[0-9a-f]{16}\.png$/.test(name))
  .sort();
if (!names.length) throw new Error('No Duxt OG images found');

let encodeUs = 0;
let cacheUs = 0;
let bytes = 0;
for (const [index, name] of names.entries()) {
  // Release native pixel buffers between batches when using --expose-gc.
  if (index % 32 === 0) {
    await setImmediate();
    global.gc?.();
  }
  const png = readFileSync(join(directory, name));
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const data = png.toString('base64');
  const rendered = new Resvg(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" xmlns:xlink="http://www.w3.org/1999/xlink"><image width="${width}" height="${height}" xlink:href="data:image/png;base64,${data}"/></svg>`,
    { font: { loadSystemFonts: false } }
  ).render();

  const start = process.threadCpuUsage();
  const encoded = rendered.asPng();
  const cold = process.threadCpuUsage(start);
  const restore = process.threadCpuUsage();
  const cached = Buffer.from(data, 'base64');
  const warm = process.threadCpuUsage(restore);
  if (!png.equals(encoded) || !png.equals(cached))
    throw new Error(`PNG bytes differ for ${name}`);
  encodeUs += cold.user + cold.system;
  cacheUs += warm.user + warm.system;
  bytes += png.length;
}
console.log(JSON.stringify({ images: names.length, bytes, encodeUs, cacheUs }));
