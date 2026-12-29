import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { hydrated } from './browser.ts';

export const COMPARISON_ROUTE = '/page-types/comparison';

/** The `::comparison` table: its words, its explanations and its scroller. */
export async function checkComparison(origin: string, page: Page) {
  const problems: string[] = [];
  const onConsole = (message: { type(): string; text(): string }) => {
    if (/hydration/i.test(message.text())) problems.push(message.text());
  };
  page.on('console', onConsole);
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto(`${origin}${COMPARISON_ROUTE}`);
  await hydrated(page);

  const article = page.getByRole('article');
  const toc = page.getByRole('navigation', { name: 'On this page' });
  assert.deepEqual(await toc.getByRole('link').allTextContents(), [
    'Products',
    'Support'
  ]);

  // A jump within the page asks for nothing: a route guard that opened the
  // collection for it would move focus and scroll only once that had loaded.
  const opened: string[] = [];
  page.on('request', (request) => {
    if (/_payload\.json|__nuxt_content/.test(request.url()))
      opened.push(request.url());
  });

  // The sticky header and section band are visual copies. Each heading in
  // the fixture has one data table and the copies stay out of the role tree.
  assert.equal(await article.getByRole('table').count(), 2);
  const products = article.locator('h2#products + [data-duxt-comparison]');
  const support = article.locator('h2#support + [data-duxt-comparison]');
  for (const [section, name, row] of [
    [support, 'Support', 'Email support'],
    [products, 'Products', 'Offline']
  ] as const) {
    const heading = toc.getByRole('link', { name, exact: true });
    const hash = `#${name.toLowerCase()}`;
    assert.equal(await heading.getAttribute('href'), hash);
    await heading.click();
    await page.waitForURL((url) => url.hash === hash);
    const data = section.getByRole('table');
    assert.equal(await data.count(), 1);
    assert.ok(
      await data.getByRole('rowheader', { name: row, exact: true }).isVisible()
    );
    const bar = section.locator('[data-duxt-comparison-bar]');
    assert.equal(await bar.getAttribute('aria-hidden'), 'true');
    assert.notEqual(await bar.getAttribute('inert'), null);
    assert.ok(await bar.locator('thead').isVisible());
    assert.equal(await bar.getByRole('table').count(), 0);
  }
  await page
    .locator('h2#products:focus')
    .waitFor({ timeout: 10_000 })
    .catch(() => assert.fail('A jump focuses its heading'));
  assert.deepEqual(opened, [], 'A jump within the page opens no collection');
  const table = products.getByRole('table');
  const supportTable = support.getByRole('table');
  assert.equal(await table.getByRole('columnheader').count(), 5);
  assert.equal(await supportTable.getByRole('columnheader').count(), 2);
  assert.equal(
    await supportTable.locator('tbody').getByRole('cell').count(),
    2
  );
  assert.equal(await table.getByRole('button').count(), 4);
  assert.equal(await supportTable.getByRole('button').count(), 0);

  const scroller = products.getByRole('group', { name: 'Comparison table' });
  const [wide, contents, intro] = await Promise.all([
    scroller.boundingBox(),
    toc.boundingBox(),
    page
      .getByText('Compare the tools by capability', { exact: false })
      .boundingBox()
  ]);
  assert.ok(wide && contents && intro);
  assert.ok(wide.width > intro.width, 'The table extends beyond the prose');
  assert.ok(
    wide.x + wide.width <= contents.x,
    'The outline sits beside the table'
  );
  assert.ok(wide.x >= 16, 'The table has a viewport gutter');

  const cells = (row: string) =>
    table
      .getByRole('row')
      .filter({ has: page.getByRole('rowheader', { name: row }) })
      .getByRole('cell');
  const cell = (row: string, column: number) => cells(row).nth(column);

  // The words are in the cells, whatever the icons look like.
  assert.equal((await cell('Offline', 0).innerText()).trim(), 'Yes');
  assert.equal((await cell('Offline', 1).innerText()).trim(), 'No');
  assert.equal(await cells('Offline').getByRole('button').count(), 0);
  const citations = [
    [2, 'https://example.com/offline'],
    [3, 'https://example.com/available']
  ] as const;
  for (const [column, href] of citations) {
    const cited = cell('Offline', column);
    const link = cited.getByRole('link', { name: 'Source' });
    assert.equal(await link.getAttribute('href', { timeout: 5000 }), href);
  }
  assert.match(await cell('Automatic updates', 2).innerText(), /Yes\s*, since/);
  assert.equal((await cell('Licence', 1).innerText()).trim(), 'GPL');
  assert.deepEqual(
    await cells('Data retention').allTextContents(),
    Array.from({ length: 4 }, () => 'Unknown')
  );

  // The highlight is one whole column, and an unknown name is none.
  assert.deepEqual(
    await table
      .locator('tr')
      .evaluateAll((rows) =>
        rows.map((row) =>
          [...row.children].flatMap((child, index) =>
            child.hasAttribute('data-highlighted') ? [index] : []
          )
        )
      ),
    Array.from({ length: 7 }, () => [1])
  );
  assert.equal(await supportTable.locator('[data-highlighted]').count(), 0);

  // The visible product name and its answers share a tint. Group labels
  // span the row without the column's old vertical edges.
  const highlight = await products.evaluate((root) => {
    const header = root.querySelector(
      '[data-duxt-comparison-bar] thead th:nth-child(2)'
    )!;
    const cells = [
      ...root.querySelectorAll('[role=group] tbody [data-highlighted]')
    ];
    const answers = cells.filter((cell) =>
      cell.parentElement!.querySelector('th[scope=row]')
    );
    return {
      tint: getComputedStyle(header).backgroundColor,
      fills: answers.map((cell) => getComputedStyle(cell).backgroundColor),
      square: [header, ...cells].every((cell) => {
        const style = getComputedStyle(cell);
        return style.borderRadius === '0px' && style.boxShadow === 'none';
      })
    };
  });
  assert.notEqual(highlight.tint, 'rgba(0, 0, 0, 0)');
  assert.deepEqual(highlight.fills, Array(5).fill(highlight.tint));
  assert.ok(highlight.square, 'No frame or rounded corners interrupt the rows');

  // The word over the features is read out and not shown.
  const corner = await table
    .getByRole('columnheader', { name: 'Feature', exact: true })
    .locator('span')
    .first()
    .boundingBox();
  assert.ok(corner && corner.width <= 1, JSON.stringify(corner));

  // A row that names no product is the title of the rows below it.
  assert.deepEqual(
    await table
      .locator('tbody')
      .evaluateAll((groups) =>
        groups.map((group) => [
          group.querySelector('th[scope=rowgroup]')?.textContent?.trim(),
          group.querySelectorAll('th[scope=row]').length
        ])
      ),
    [
      [undefined, 2],
      ['Details', 3]
    ]
  );

  // The readable header keeps the link and the sticky header draws its logo.
  const product = table.getByRole('link', { name: 'acme', exact: true });
  const productUrl = 'https://example.com/acme';
  assert.equal(await product.getAttribute('href'), productUrl);
  const logo = await products
    .locator(`[data-duxt-comparison-bar] thead a[href="${productUrl}"] img`)
    .boundingBox();
  assert.ok(
    logo && logo.height === 20,
    `A small logo: ${JSON.stringify(logo)}`
  );
  assert.equal(await table.locator('thead button').count(), 0);

  // The keyboard scrolls the products while the feature names stay.
  await page.setViewportSize({ width: 320, height: 800 });
  const feature = table.getByRole('rowheader', { name: 'Offline' });
  const before = await feature.boundingBox();
  await scroller.focus();
  for (let press = 0; press < 5; press++)
    await page.keyboard.press('ArrowRight');
  await page.waitForFunction(
    () =>
      document.querySelector('[data-duxt-comparison] [role=group]')!
        .scrollLeft > 100
  );
  const after = await feature.boundingBox();
  assert.ok(before && after);
  assert.ok(
    Math.abs(after.x - before.x) < 1,
    `The feature names stay in view: ${before.x} → ${after.x}`
  );
  assert.ok(
    after.width < 160,
    `The feature names leave half a phone to the products: ${after.width}`
  );

  // An explanation opens by keyboard, and Escape returns to its button.
  const explain = table.getByRole('button', { name: 'Explain “Partly”' });
  const dialog = page.getByRole('dialog', { name: 'Partly' });
  await explain.focus();
  assert.equal(await dialog.count(), 0);
  await page.keyboard.press('Enter');
  await dialog.waitFor();
  assert.match(await dialog.innerText(), /only with --auto/);
  const box = await dialog.boundingBox();
  assert.ok(
    box && box.x >= 0 && box.x + box.width <= 320,
    `The explanation fits a phone: ${JSON.stringify(box)}`
  );
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.ok(
    await explain.evaluate((button) => button === document.activeElement),
    'Escape returns the focus to the button'
  );
  // Tabbing back must not leave a button under the sticky column.
  const button = table.getByRole('button', { name: 'Explain “Yes”' });
  await page.keyboard.press('Shift+Tab');
  const target = await button.boundingBox();
  const column = await feature.boundingBox();
  assert.ok(target && column);
  assert.ok(
    await button.evaluate((element) => element === document.activeElement)
  );
  assert.ok(
    target.x >= column.x + column.width,
    `A focused button is clear of the sticky column: ${JSON.stringify({ target, column })}`
  );

  // Pointing opens an explanation and leaving closes it, unless a click kept it.
  await page.setViewportSize({ width: 1440, height: 800 });
  const away = () => page.mouse.move(2, 2);
  await explain.hover();
  await dialog.waitFor();
  assert.ok(
    await button.evaluate((element) => element === document.activeElement),
    'Pointing leaves the focus where it is'
  );
  await dialog.hover();
  await page.waitForTimeout(400);
  assert.equal(await dialog.count(), 1, 'The pointer can enter the text');
  await away();
  await dialog.waitFor({ state: 'detached' });
  await explain.hover();
  await dialog.waitFor();
  await explain.click();
  await away();
  await page.waitForTimeout(400);
  assert.equal(await dialog.count(), 1, 'A click keeps the explanation open');
  await explain.click();
  await away();
  await dialog.waitFor({ state: 'detached' });

  const unknown = table.getByRole('button', { name: 'Explain “Unknown”' });
  const unknownDialog = page.getByRole('dialog', { name: 'Unknown' });
  const unknownText = unknownDialog.getByText('No public retention policy.');
  await unknown.focus();
  await page.keyboard.press('Enter');
  await unknownText.waitFor();
  await page.keyboard.press('Escape');
  await unknownDialog.waitFor({ state: 'detached' });
  await unknown.hover();
  await unknownText.waitFor();
  await away();
  await unknownDialog.waitFor({ state: 'detached' });

  // A product's column is centred, and `--:` moves it to the end.
  assert.deepEqual(
    await table
      .getByRole('row')
      .nth(1)
      .locator('th, td')
      .evaluateAll((cells) =>
        cells.map((element) => getComputedStyle(element).textAlign)
      ),
    ['start', 'center', 'center', 'center', 'end']
  );

  // And by touch, where there is no hover.
  const browser = page.context().browser()!;
  const phone = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 412, height: 800 }
  });
  const touch = await phone.newPage();
  touch.on('console', onConsole);
  await touch.goto(`${origin}${COMPARISON_ROUTE}`);
  await hydrated(touch);
  const no = touch.getByRole('button', { name: 'Explain “No”' });
  await no.tap();
  await touch
    .getByRole('dialog', { name: 'No' })
    .getByText('Not planned.')
    .waitFor();
  await no.tap();
  await touch.getByRole('button', { name: 'Explain “Unknown”' }).tap();
  await touch
    .getByRole('dialog', { name: 'Unknown' })
    .getByText('No public retention policy.')
    .waitFor();
  await phone.close();

  page.off('console', onConsole);
  assert.deepEqual(problems, [], 'The table hydrates as the server drew it');

  const markdown = await (
    await fetch(`${origin}${COMPARISON_ROUTE}.md`)
  ).text();
  assert.match(
    markdown,
    /^\| Offline +\| Yes +\| No +\| +No \[Source\]\(https:\/\/example\.com\/offline\)/m
  );
  assert.match(
    markdown,
    /Partly \(only with `--auto`, see \[the installation\]/
  );
  assert.match(markdown, /^\| Licence +\| MIT +\| GPL +\|/m);
  assert.match(
    markdown,
    /^\| Data retention +\| Unknown +\| Unknown \(No public retention policy\.\) +\| +Unknown +\| +Unknown \|$/m
  );
  assert.doesNotMatch(markdown, /::comparison|:(?:yes|no|partly|unknown)\b/);
}
