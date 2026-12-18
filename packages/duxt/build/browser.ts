import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

/**
 * A Chromium-family browser already on this machine, or null.
 *
 * Ordered by how deliberate the answer is: an explicit environment variable,
 * then the browsers a distribution or a runner image installs, then one on
 * `PATH`, then a Playwright cache left by any project on the machine. `playwright-core` is a
 * driver and nothing else — it neither downloads nor looks for a browser, which
 * is precisely why it is affordable here.
 */
export function browserPath(): string | null {
  const named = [
    process.env.DUXT_BROWSER,
    process.env.CHROME_PATH,
    process.env.PUPPETEER_EXECUTABLE_PATH
  ].filter(Boolean) as string[];

  const installed = [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
    '/snap/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium'
  ];

  return (
    [...named, ...installed, ...onPath(), ...cached()].find((path) =>
      existsSync(path)
    ) ?? null
  );
}

export async function launchBrowser(executablePath: string) {
  const { chromium } = await import('playwright-core');
  return chromium.launch({
    executablePath,
    args: ['--no-sandbox']
  });
}

/**
 * A browser on `PATH`, under the names its builds are started by.
 *
 * The one channel a verifier has: it clears the environment and the home
 * directory, and puts a toolchain it was handed on `PATH`.
 */
function onPath(): string[] {
  const names = [
    'google-chrome',
    'google-chrome-stable',
    'chromium',
    'chromium-browser',
    'chrome',
    'microsoft-edge'
  ];

  return (process.env.PATH ?? '')
    .split(delimiter)
    .filter(Boolean)
    .flatMap((directory) => names.map((name) => join(directory, name)));
}

/** Chromium builds in a Playwright browser cache, newest revision first. */
function cached(): string[] {
  const cache =
    process.env.PLAYWRIGHT_BROWSERS_PATH ||
    join(homedir(), '.cache', 'ms-playwright');

  let entries: string[];
  try {
    entries = readdirSync(cache);
  } catch {
    return [];
  }
  const revisions = entries
    .filter((entry) => entry.startsWith('chromium-'))
    .sort(
      (a, b) =>
        Number.parseInt(b.slice(9), 10) - Number.parseInt(a.slice(9), 10)
    );

  return revisions.flatMap((revision) => [
    join(cache, revision, 'chrome-linux64', 'chrome'),
    join(cache, revision, 'chrome-linux', 'chrome'),
    join(
      cache,
      revision,
      'chrome-mac',
      'Chromium.app',
      'Contents',
      'MacOS',
      'Chromium'
    )
  ]);
}
