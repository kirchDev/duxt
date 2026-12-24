import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright-core';
import { checkMediaViewer } from './media-viewer.ts';

async function measureDiagram(svg: Locator) {
  await svg.waitFor();
  return svg.evaluate((element) => {
    let box = element.parentElement;
    while (box && getComputedStyle(box).overflowX !== 'auto')
      box = box.parentElement;
    if (!box) throw new Error('Mermaid diagram has no horizontal scroller');

    const diagram = element.getBoundingClientRect();
    const style = getComputedStyle(box);
    const paddingLeft = Number.parseFloat(style.paddingLeft);
    const boxWidth =
      box.clientWidth - paddingLeft - Number.parseFloat(style.paddingRight);
    const boxLeft =
      box.getBoundingClientRect().left + box.clientLeft + paddingLeft;
    return {
      width: diagram.width,
      boxWidth,
      cap: Number.parseFloat(getComputedStyle(element).maxWidth),
      centerOffset: diagram.left - boxLeft - (boxWidth - diagram.width) / 2
    };
  });
}

export async function checkMermaidWidths(page: Page) {
  const diagrams = page
    .locator('[data-mermaid-built] svg[aria-roledescription]')
    .filter({ visible: true });
  const wide = await measureDiagram(
    diagrams.filter({ hasText: 'CUSTOMER_ACCOUNT' })
  );
  assert.ok(
    wide.boxWidth > 300 && wide.cap > wide.boxWidth,
    `Wide fixture must be column-limited above 300px: ${JSON.stringify(wide)}`
  );
  assert.ok(
    Math.abs(wide.width - wide.boxWidth) < 1,
    `Wide diagram must fill the box: ${JSON.stringify(wide)}`
  );

  const narrow = await measureDiagram(diagrams.filter({ hasText: 'Right' }));
  assert.ok(
    narrow.cap < narrow.boxWidth,
    `Narrow fixture must be capped by Mermaid: ${JSON.stringify(narrow)}`
  );
  assert.ok(
    Math.abs(narrow.width - narrow.cap) < 1,
    `Narrow diagram must render at its cap: ${JSON.stringify(narrow)}`
  );
  assert.ok(
    Math.abs(narrow.centerOffset) < 1,
    `Narrow diagram must be centered: ${JSON.stringify(narrow)}`
  );
}

/**
 * A diagram opens into the same viewer as an image, larger than the column it
 * was fitted to, and Escape closes it. Measured against the diagram's own
 * in-page width, so a viewer that opened at column size fails. The rest of the
 * viewer, on a desktop and by touch, is checked on pages of its own.
 */
export async function checkMermaidViewer(page: Page) {
  const svg = page
    .locator('[data-mermaid-built] svg[aria-roledescription]')
    .filter({ hasText: 'CUSTOMER_ACCOUNT', visible: true });
  const inPage = (await svg.boundingBox())?.width ?? 0;
  await svg.locator('xpath=ancestor::button[1]').click();
  const viewed = page.locator('[role="dialog"] [data-viewer-image] svg');
  await viewed.waitFor();
  const inViewer = (await viewed.boundingBox())?.width ?? 0;
  assert.ok(
    inPage > 0 && inViewer > inPage * 1.2,
    `The viewer must show the diagram larger than the page: ${JSON.stringify({ inPage, inViewer })}`
  );
  await page.keyboard.press('Escape');
  await viewed.waitFor({ state: 'detached' });
  await checkMediaViewer(page.context().browser()!, {
    url: page.url(),
    trigger: 'Enlarge diagram'
  });
}
