import {
  chmodSync,
  existsSync,
  mkdtempSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { browserPath } from '../scripts/browser.ts';

vi.mock('node:fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:fs')>()),
  existsSync: vi.fn()
}));

const roots: string[] = [];
afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(existsSync).mockReset();
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

/** A machine with no browser but the ones this test puts there. */
function bare() {
  const root = mkdtempSync(join(tmpdir(), 'duxt-browser-'));
  roots.push(root);
  for (const name of [
    'DUXT_BROWSER',
    'CHROME_PATH',
    'PUPPETEER_EXECUTABLE_PATH'
  ])
    vi.stubEnv(name, '');
  vi.stubEnv('PLAYWRIGHT_BROWSERS_PATH', join(root, 'no-cache'));
  vi.stubEnv('PATH', root);
  return root;
}

it('finds a browser that is only on PATH', async () => {
  const fs = await vi.importActual<typeof import('node:fs')>('node:fs');
  const root = bare();
  vi.mocked(existsSync).mockImplementation(
    (path) =>
      typeof path === 'string' && dirname(path) === root && fs.existsSync(path)
  );
  expect(browserPath()).toBeNull();

  const chrome = join(root, 'chrome');
  writeFileSync(chrome, '#!/bin/sh\n');
  chmodSync(chrome, 0o755);
  expect(browserPath()).toBe(chrome);
});
