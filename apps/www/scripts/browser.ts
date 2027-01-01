import type { Frame, Page } from 'playwright-core';
import { launchBrowser } from '../../../packages/duxt/build/browser.ts';
export {
  browserPath,
  launchBrowser
} from '../../../packages/duxt/build/browser.ts';
export type { Page };

/** Wait for Nuxt to attach handlers before interacting with SSR markup. */
export async function hydrated(page: Page | Frame) {
  await page.waitForFunction(
    () => {
      const root = document.querySelector('#__nuxt') as Element & {
        __vue_app__?: {
          config: { globalProperties: { $nuxt?: { isHydrating: boolean } } };
        };
      };
      return (
        root?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false
      );
    },
    undefined,
    { timeout: 60_000 }
  );
}

let clipboard: Promise<unknown> = Promise.resolve();

/**
 * All contexts of a browser share one clipboard, and the checks run side by
 * side. Copying and reading it back take turns here, and nothing else does.
 */
export function withClipboard<T>(use: () => Promise<T>): Promise<T> {
  const turn = clipboard.then(use);
  // A failed turn is reported by its own check and holds up no other.
  clipboard = turn.catch(() => {});
  return turn;
}

/** Probe the executable with the same launch options as the browser checks. */
export async function probeBrowser(executablePath: string): Promise<void> {
  const browser = await launchBrowser(executablePath);
  await browser.close();
}

/**
 * What to print when there is none.
 *
 * Says which check went without rather than only that one did, because these
 * run one after another in `pnpm check` and a bare "no browser was found" in a
 * long log names nothing.
 */
export function missingBrowser(check: string): string {
  return (
    `\n${check} could not run: no Chromium-family browser was found.\n` +
    '  Point DUXT_BROWSER at an installed Chrome, Chromium or Edge.\n'
  );
}
