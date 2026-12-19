import assert from 'node:assert/strict';
import type { Browser } from 'playwright-core';
import { hydrated } from './browser.ts';

export async function checkComparisonLayout(browser: Browser, origin: string) {
  for (const [locale, label] of [
    ['', 'Compare tools'],
    ['/de-DE', 'Tools vergleichen']
  ]) {
    for (const width of [1440, 412]) {
      const page = await browser.newPage({
        locale: locale ? 'de-DE' : 'en-GB',
        viewport: { width, height: 900 }
      });
      const path = `${locale}/getting-started/comparison`;
      const scenario = `${path} at ${width}px`;
      const group = '[data-duxt-comparison-page] [data-duxt-comparison-group]';
      try {
        await page.goto(`${origin}${locale || '/'}`);
        await hydrated(page);
        // Arm the sampler on the landing document, before the link changes routes.
        const frames = await page.evaluateHandle(
          ({ path, group }) => {
            const sample = () => {
              const element = document.querySelector(group);
              if (!element?.checkVisibility()) return;
              const { width, left } = element.getBoundingClientRect();
              return { width, left };
            };
            const result = {
              first: undefined as ReturnType<typeof sample>,
              sample
            };
            function frame() {
              if (location.pathname === path) result.first = sample();
              if (!result.first) requestAnimationFrame(frame);
            }
            requestAnimationFrame(frame);
            return result;
          },
          { path, group }
        );
        await page.getByRole('link', { name: label, exact: true }).click();
        await page.waitForURL(`${origin}${path}`);
        await page.locator(group).first().waitFor();
        await page.waitForLoadState('networkidle');
        const { first, settled } = await frames.evaluate(async (result) => {
          await document.fonts.ready;
          await new Promise((resolve) => requestAnimationFrame(resolve));
          return { first: result.first, settled: result.sample() };
        });
        assert.ok(
          first?.width && settled?.width,
          `${scenario} painted during client navigation`
        );
        assert.deepEqual(
          first,
          settled,
          `${scenario} keeps its first painted width and left offset`
        );
        console.log(
          `Comparison layout: ${scenario}, ${first.width}px wide at x=${first.left} from first paint.`
        );
      } finally {
        await page.close();
      }
    }
  }
}
