import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  readSync
} from 'node:fs';

let shared = Buffer.allocUnsafeSlow(1 << 20);

/**
 * `readFileSync` into one buffer that the next call writes over: use the bytes
 * first. In a loop over all pages, a new buffer per file makes V8 collect the
 * whole heap again and again.
 */
export function readShared(file: string | number): Buffer {
  if (typeof file === 'string') {
    const fd = openSync(file, 'r');
    try {
      return readShared(fd);
    } finally {
      closeSync(fd);
    }
  }
  for (let length = 0; ;) {
    if (length === shared.length) {
      const larger = Buffer.allocUnsafeSlow(length * 2);
      shared.copy(larger);
      shared = larger;
    }
    const read = readSync(file, shared, length, shared.length - length, null);
    if (!read) return shared.subarray(0, length);
    length += read;
  }
}

export function readRegularFile(
  path: string,
  read: (fd: number) => Buffer = readFileSync
): Buffer | undefined {
  try {
    // O_NONBLOCK lets us reject a FIFO without waiting for a writer.
    const fd = openSync(
      path,
      constants.O_RDONLY |
        (constants.O_NOFOLLOW ?? 0) |
        (constants.O_NONBLOCK ?? 0)
    );
    try {
      const opened = fstatSync(fd);
      if (!opened.isFile()) return;
      // On platforms without O_NOFOLLOW, compare the path with the open file.
      if (constants.O_NOFOLLOW === undefined) {
        const named = lstatSync(path);
        if (
          !named.isFile() ||
          named.dev !== opened.dev ||
          named.ino !== opened.ino
        )
          return;
      }
      return read(fd);
    } finally {
      closeSync(fd);
    }
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (['ENOENT', 'ENOTDIR', 'EISDIR', 'ELOOP'].includes(code ?? '')) return;
    throw error;
  }
}
