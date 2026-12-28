import assert from 'node:assert/strict';
import type { Browser } from 'playwright-core';
import { hydrated } from './browser.ts';

const VERSION = /\bv?\d+\.(?:\d+|x)\b/;

/**
 * The header shows no version on any page or width, and below `lg` the menu
 * carries it instead (#271).
 */
export async function checkHeaderVersion(
  browser: Browser,
  origin: string,
  demoOrigin: string
) {
  for (const width of [412, 820, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 }
    });
    const page = await context.newPage();
    try {
      for (const url of [
        origin,
        `${origin}/getting-started/installation`,
        `${origin}/showcase`,
        `${demoOrigin}/docs/v2.x`
      ]) {
        const where = `${url} at ${width}px`;
        await page.goto(url);
        await hydrated(page);
        const header = await page.locator('header').first().innerText();
        assert.ok(header.trim(), `${where} draws a header to read`);
        assert.doesNotMatch(header, VERSION, `${where}: version in the header`);
        if (width >= 1024) continue;

        await page
          .getByRole('button', { name: 'Open navigation', exact: true })
          .click();
        const sheet = page.locator('[data-mobile="true"][role="dialog"]');
        await sheet.waitFor();
        const trigger = sheet
          .locator('[data-duxt-version-trigger]')
          .filter({ visible: true });
        await trigger.first().waitFor({ timeout: 10_000 });
        assert.match(
          await trigger.first().innerText(),
          VERSION,
          `${where}: the menu names the version`
        );

        // Widened past `lg`, the burger is gone and the sheet with it.
        await page.setViewportSize({ width: 1280, height: 800 });
        await sheet
          .waitFor({ state: 'detached', timeout: 10_000 })
          .catch(() => {
            throw new Error(
              `${where}: the menu stays open once the window is wide`
            );
          });
        await page.setViewportSize({ width, height: 900 });
      }
    } finally {
      await context.close();
    }
  }
  console.log('Header: no version at any width; the menu carries it below lg.');
}
