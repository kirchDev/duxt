import { execFileSync } from 'node:child_process';
import {
  closeSync,
  constants,
  fstatSync,
  openSync,
  readFileSync
} from 'node:fs';

export const captureWidth = 1920;
export const captureHeight = 1080;
export const maxCaptureBytes = 5 * 1024 * 1024;
export const maxPreviewBytes = 350 * 1024;

const pngHeader = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

export function readCapture(data: Buffer) {
  if (
    data.length < 33 ||
    data.length > maxCaptureBytes ||
    !data.subarray(0, 16).equals(pngHeader) ||
    data.readUInt32BE(16) !== captureWidth ||
    data.readUInt32BE(20) !== captureHeight
  ) {
    throw new Error(
      `Expected a ${captureWidth} × ${captureHeight} PNG screenshot under 5 MiB.`
    );
  }
  return data;
}

export function convertCapture(source: string) {
  const screenshot = openSync(
    source,
    constants.O_RDONLY | constants.O_NOFOLLOW
  );
  let input: Buffer;
  try {
    const stat = fstatSync(screenshot);
    if (!stat.isFile()) {
      throw new Error('The screenshot must be a regular file.');
    }
    if (stat.size > maxCaptureBytes) {
      throw new Error('The screenshot exceeds 5 MiB.');
    }
    input = readCapture(readFileSync(screenshot));
  } finally {
    closeSync(screenshot);
  }
  const output = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-xerror',
      '-threads',
      '1',
      '-f',
      'png_pipe',
      '-i',
      'pipe:0',
      '-frames:v',
      '1',
      '-vf',
      'scale=1280:720:flags=lanczos',
      '-map_metadata',
      '-1',
      '-c:v',
      'libwebp',
      '-quality',
      '78',
      '-f',
      'webp',
      'pipe:1'
    ],
    {
      input,
      env: { PATH: process.env.PATH, TMPDIR: process.env.TMPDIR },
      maxBuffer: maxPreviewBytes + 1,
      timeout: 15_000
    }
  );
  if (!output.length || output.length > maxPreviewBytes) {
    throw new Error('The optimized preview exceeds 350 KiB or is empty.');
  }
  return output;
}
