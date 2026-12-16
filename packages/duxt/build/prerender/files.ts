import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync
} from 'node:fs';

export function readRegularFile(path: string): Buffer | undefined {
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
      return readFileSync(fd);
    } finally {
      closeSync(fd);
    }
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (['ENOENT', 'ENOTDIR', 'EISDIR', 'ELOOP'].includes(code ?? '')) return;
    throw error;
  }
}
