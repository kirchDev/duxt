/**
 * `since` on the built site marks what arrived within the release line being
 * read, with a version badge by the page title and New badges in the sidebar.
 *
 * The demo's versions page arrived in `v2.1.0`, its Harbour folder in
 * `v3.1.0` and the Moorings page in it in `v3.2.0` (`demo/docs/1.versions.md`,
 * `8.nesting/1.harbour/`). Read on `v3.x`, the versions page's badge is older
 * than the line and draws nothing, while the folder and Moorings show badges.
 * Read on `v2.x`, the versions page's label shows. The same selector
 * checks both presence and absence in a heading.
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { hydrated } from './browser.ts';

const badges = (page: Page, scope: string) =>
  page.locator(`${scope} [data-duxt-since]`).evaluateAll((nodes) =>
    nodes.map((node) => ({
      label: node.getAttribute('aria-label')?.trim(),
      text: node.textContent?.trim(),
      decorativeIcon: Boolean(
        node.querySelector('.iconify[aria-hidden="true"]')
      )
    }))
  );

export async function checkSinceBadges(page: Page, origin: string) {
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto(`${origin}/docs/nesting/harbour/arrival`);
  await hydrated(page);
  assert.deepEqual(
    await badges(page, 'nav[aria-label="Documentation"]'),
    [
      { label: 'New in v3.1.0', text: 'New', decorativeIcon: true },
      { label: 'New in v3.2.0', text: 'New', decorativeIcon: true }
    ],
    'the Harbour folder and Moorings page show New badges with decorative icons and accessible version labels'
  );

  await page.goto(`${origin}/docs/versions`);
  await hydrated(page);
  assert.deepEqual(
    await badges(page, 'main h1'),
    [],
    'a page since v2.1.0 draws no badge on v3.x, whose whole line has it'
  );

  await page.goto(`${origin}/docs/v2.x/versions`);
  await hydrated(page);
  assert.deepEqual(
    await badges(page, 'main h1'),
    [{ label: 'New in v2.1.0', text: 'v2.1.0', decorativeIcon: true }],
    'a page since v2.1.0 shows its badge beside the title on v2.x'
  );
}
