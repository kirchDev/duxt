/**
 * `since` on the built site: a badge marks what arrived within the release
 * line being read, beside a page's title and a folder's sidebar entry.
 *
 * The demo's versions page arrived in `v2.1.0`, its Harbour folder in
 * `v3.1.0` and the Moorings page in it in `v3.2.0` (`demo/docs/1.versions.md`,
 * `8.nesting/1.harbour/`). Read on `v3.x`, the versions page's badge is older
 * than the line and draws nothing, while the folder's and Moorings' are news;
 * read on `v2.x`, the versions page's badge shows. Each
 * absence is asserted beside a presence read with the same selector, so a
 * selector that stopped matching fails instead of passing for no badge.
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { hydrated } from './browser.ts';

const badges = (page: Page, scope: string) =>
  page
    .locator(`${scope} [data-duxt-since]`)
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('aria-label')?.trim() ?? '')
    );

export async function checkSinceBadges(page: Page, origin: string) {
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto(`${origin}/demo/nesting/harbour/arrival`);
  await hydrated(page);
  assert.deepEqual(
    await badges(page, 'nav[aria-label="Documentation"]'),
    ['New in v3.1.0', 'New in v3.2.0'],
    'the Harbour folder (v3.1.0) and its Moorings page (v3.2.0) arrived within v3.x and show their badges in the sidebar'
  );

  await page.goto(`${origin}/demo/versions`);
  await hydrated(page);
  assert.deepEqual(
    await badges(page, 'main h1'),
    [],
    'a page since v2.1.0 draws no badge on v3.x, whose whole line has it'
  );

  await page.goto(`${origin}/demo/v2.x/versions`);
  await hydrated(page);
  assert.deepEqual(
    await badges(page, 'main h1'),
    ['New in v2.1.0'],
    'a page since v2.1.0 shows its badge beside the title on v2.x'
  );
}
