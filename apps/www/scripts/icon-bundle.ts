import assert from 'node:assert/strict';
import type { Browser } from 'playwright-core';
import { hydrated, withClipboard } from './browser.ts';

const ICONS = '/api/_nuxt_icon/';

/** A button whose icon changes, on a page that brings only the first one. */
const BUTTONS = [
  {
    path: '/',
    before: 'Switch to dark theme',
    after: 'Switch to light theme',
    icon: 'sun'
  },
  {
    path: '/getting-started/installation',
    before: 'Copy code',
    after: 'Copied',
    icon: 'check'
  }
] as const;

/** An icon that changes comes from the client bundle, without a request. */
export async function checkIconBundle(browser: Browser, origin: string) {
  for (const { path, before, after, icon } of BUTTONS) {
    const response = await fetch(`${origin}${ICONS}lucide.json?icons=${icon}`);
    const { icons } = (await response.json()) as {
      icons: Record<string, { body: string }>;
    };
    const drawing = /\sd="([^"]+)"/.exec(icons[icon]?.body ?? '')?.[1];
    assert.ok(drawing, `lucide:${icon} exists`);

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: 'light',
      permissions: ['clipboard-read', 'clipboard-write'],
      serviceWorkers: 'block'
    });
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    try {
      const page = await context.newPage();
      const requests: string[] = [];
      const hydration: string[] = [];
      page.on('request', (request) => {
        if (request.url().includes(ICONS)) requests.push(request.url());
      });
      page.on('console', (message) => {
        if (/hydration/i.test(message.text())) hydration.push(message.text());
      });

      assert.equal((await page.goto(origin + path))?.status(), 200);
      await hydrated(page);
      await page.evaluate(
        () => new Promise((resolve) => requestIdleCallback(resolve))
      );
      assert.deepEqual(requests, [], `${path} loads without an icon request`);
      assert.deepEqual(hydration, [], `${path} hydrates cleanly`);

      // An icon that is fetched after all stays away while the button is read.
      await page.route(`**${ICONS}**`, async (route) => {
        await released;
        await route.continue().catch(() => undefined);
      });
      const button = (name: string) =>
        page
          .getByRole('button', { name, exact: true })
          .filter({ visible: true })
          .first();
      // The second one copies what it stands beside.
      const drawn = await withClipboard(async () => {
        await button(before).click();
        return button(after).locator('svg').innerHTML();
      });
      assert.ok(
        drawn.includes(drawing),
        `${path}: “${after}” draws lucide:${icon} at once, not “${drawn}”`
      );
      assert.deepEqual(requests, [], `${path}: “${after}” fetches no icon`);
    } finally {
      release();
      await context.close();
    }
  }
}
