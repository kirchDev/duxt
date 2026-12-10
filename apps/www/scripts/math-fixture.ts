import assert from 'node:assert/strict';
import type { Page, Response } from 'playwright-core';

export const MATH_ROUTE = '/demo/math';
const ASSET_PATH = '/_duxt/math/';
const FRACTION = String.raw`\frac{numerator}{denominator}`;
const DISPLAY = [
  '$$',
  String.raw`\underbrace{a_1 + a_2 + a_3 + a_4 + a_5 + a_6 + a_7 + a_8 + a_9 + a_{10} + a_{11} + a_{12}}_{\text{sum}}`,
  String.raw`= \sum_{i=1}^{12} a_i`,
  '$$'
].join('\n');

export async function checkMathFixture(page: Page, response: Response) {
  const html = await response.text();
  assert.match(
    html,
    /<mfrac>/,
    'the initial HTML contains the semantic fraction'
  );
  assert.match(html, /<link[^>]*href="\/_duxt\/math\/katex\.css"/);
  const measurements = await page.evaluate(async () => {
    await document.fonts.ready;
    const display = document.querySelector<HTMLElement>('.duxt-math-display')!;
    const visual = display.querySelector<HTMLElement>('.katex-html')!;
    const formula = document.querySelector('main .katex')!;
    const root = document.documentElement;
    const originalDark = root.classList.contains('dark');
    const colorMatches = () =>
      getComputedStyle(formula).color ===
      getComputedStyle(formula.parentElement!).color;
    const colorMatchesFirst = colorMatches();
    root.classList.toggle('dark', !originalDark);
    const colorMatchesSecond = colorMatches();
    root.classList.toggle('dark', originalDark);
    const left =
      visual.getBoundingClientRect().left -
      display.getBoundingClientRect().left;
    display.scrollLeft = display.scrollWidth;
    return {
      colorMatches: colorMatchesFirst && colorMatchesSecond,
      expressions: [...document.querySelectorAll('main math annotation')].map(
        (node) => node.textContent
      ),
      mathNamespace: document.querySelector('main mfrac')?.namespaceURI,
      visualHidden: visual.getAttribute('aria-hidden'),
      error: document.querySelector('main .duxt-math-error')?.textContent,
      style: getComputedStyle(display).overflowX,
      firstTermReachable: left >= -1,
      scrolls: display.scrollLeft > 0,
      lastTermReachable:
        visual.getBoundingClientRect().right <=
        display.getBoundingClientRect().right + 1
    };
  });
  assert.ok(
    measurements.colorMatches,
    'math inherits the text colour in both themes'
  );
  assert.equal(
    measurements.mathNamespace,
    'http://www.w3.org/1998/Math/MathML'
  );
  assert.equal(measurements.visualHidden, 'true');
  assert.deepEqual(measurements.expressions, [
    FRACTION,
    String.raw`A = \pi r^2`,
    DISPLAY.split('\n').slice(1, -1).join('\n'),
    String.raw`\sqrt[3]{x}`
  ]);
  assert.match(
    measurements.error ?? '',
    /Invalid formula.*\$\\unknownMathCommand\{abc\}\$/
  );
  assert.equal(measurements.style, 'auto');
  assert.ok(
    measurements.scrolls &&
      measurements.firstTermReachable &&
      measurements.lastTermReachable,
    'the complete display equation can be reached by scrolling its own box'
  );
}

export async function checkMathAssetsAndExports(page: Page, origin: string) {
  const mathAssets: string[] = [];
  const servedAssets = new Set<string>();
  const record = (request: { url(): string }) => {
    if (new URL(request.url()).pathname.includes(ASSET_PATH))
      mathAssets.push(request.url());
  };
  const recordResponse = (response: Response) => {
    if (response.ok() && new URL(response.url()).pathname.includes(ASSET_PATH))
      servedAssets.add(response.url());
  };
  page.on('request', record);
  page.on('response', recordResponse);
  try {
    await page.goto(`${origin}/demo`, { waitUntil: 'networkidle' });
    assert.equal(
      mathAssets.length,
      0,
      'a formula-free page requests no math assets'
    );
    await page.goto(`${origin}${MATH_ROUTE}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    assert.ok(
      mathAssets.some(
        (url) => url.endsWith('/katex.css') && servedAssets.has(url)
      ),
      'the formula page loads its stylesheet'
    );
    assert.ok(
      mathAssets.some((url) => url.endsWith('.woff2') && servedAssets.has(url)),
      'the formula page loads KaTeX fonts'
    );
  } finally {
    page.off('request', record);
    page.off('response', recordResponse);
  }
  for (const route of [`${MATH_ROUTE}.md`, '/llms-full.txt']) {
    const response = await fetch(`${origin}${route}`);
    assert.ok(response.ok, `${route} answered ${response.status}`);
    const markdown = await response.text();
    assert.ok(
      markdown.includes(`$${FRACTION}$`) && markdown.includes(DISPLAY),
      `${route} preserves the authored delimiters, backslashes and display lines`
    );
  }
}
