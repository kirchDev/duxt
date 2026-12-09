import {
  chmodSync,
  existsSync,
  mkdtempSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { browserPath } from '../scripts/browser.ts';

const roots: string[] = [];
afterEach(() => {
  vi.unstubAllEnvs();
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

// A distribution's own browser answers first, and then this proves nothing.
const installed = [
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
  '/snap/bin/chromium'
].some((path) => existsSync(path));

it.skipIf(installed)('finds a browser that is only on PATH', () => {
  const root = bare();
  expect(browserPath()).toBeNull();

  const chrome = join(root, 'chrome');
  writeFileSync(chrome, '#!/bin/sh\n');
  chmodSync(chrome, 0o755);
  expect(browserPath()).toBe(chrome);
});
