import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright-core';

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
  const diagrams = page.locator(
    '[data-diagram-demo] svg[aria-roledescription]'
  );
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
