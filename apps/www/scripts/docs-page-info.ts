import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { hydrated } from './browser.ts';

/** Without it, the demo's own aside links fill the right column. */
const NO_LINKS = 'fixture-aside=empty';
const ARRIVAL = '/docs/nesting/harbour/arrival';

export async function checkDocsPageInfo(page: Page, origin: string) {
  await checkDetailsPlace(page, origin);
  await checkOutlineOff(page, origin);
  // A page without headings beside one with an outline, in docs and in the wiki.
  await checkTitleStays(
    page,
    origin,
    '/docs/comparison',
    '/docs/wiki-foundations'
  );
  await checkTitleStays(page, origin, '/wiki/crown', '/wiki/lumen-harbour');
}

async function open(page: Page, url: string) {
  const response = await page.goto(url);
  assert.equal(response?.status(), 200, `${url} loads`);
  await hydrated(page);
}

/** The visible parts of the page's column row, and each one's details link. */
function layout(page: Page) {
  const article = page.getByRole('article');
  const column = page.locator('[data-duxt-page-columns] > div');
  const link = { name: 'Edit this page', exact: true } as const;
  return {
    article,
    column,
    edit: page.getByRole('link', link),
    editInArticle: article.getByRole('link', link),
    editInColumn: column.getByRole('link', link)
  };
}

async function assertEditUnderText(page: Page, where: string) {
  const { article, edit, editInArticle } = layout(page);
  assert.equal(await edit.count(), 1, `${where} shows one edit link`);
  assert.equal(
    await editInArticle.count(),
    1,
    `${where} has its edit link in the article`
  );
  const text = await article.locator('.typeset').first().boundingBox();
  const link = await editInArticle.boundingBox();
  assert.ok(
    text && link && link.y >= text.y + text.height,
    `${where} has its edit link under the article text`
  );
}

/** A docs page without headings keeps the column and shows its details there. */
async function checkDetailsPlace(page: Page, origin: string) {
  await page.setViewportSize({ width: 2048, height: 900 });
  await open(page, `${origin}${ARRIVAL}?${NO_LINKS}`);
  const { article, column, edit, editInColumn } = layout(page);
  assert.deepEqual(await article.getByRole('heading').allTextContents(), [
    'Arrival'
  ]);
  assert.equal(
    await page
      .getByRole('navigation', { name: 'Community', exact: true })
      .count(),
    0,
    'The fixture has no aside links'
  );

  const wide = `${ARRIVAL} at 2048px`;
  assert.equal(await edit.count(), 1, `${wide} shows one edit link`);
  assert.equal(
    await editInColumn.count(),
    1,
    `${wide} has its edit link in the right column`
  );
  const articleBox = await article.boundingBox();
  const editBox = await edit.boundingBox();
  assert.ok(
    articleBox && editBox && editBox.x >= articleBox.x + articleBox.width,
    `${wide} has its edit link beside the article`
  );

  await page.setViewportSize({ width: 412, height: 900 });
  await column.waitFor({ state: 'hidden' });
  await assertEditUnderText(page, `${ARRIVAL} at 412px`);
}

/** The page's own switch and the site's give the column's space back. */
async function checkOutlineOff(page: Page, origin: string) {
  await page.setViewportSize({ width: 2048, height: 900 });
  for (const [path, query] of [
    ['/docs/without-contents', NO_LINKS],
    // Neither page has a `toc` field of its own.
    ['/docs/source', `${NO_LINKS}&fixture-toc=off`],
    ['/wiki/lumen-harbour', `${NO_LINKS}&fixture-toc=off`]
  ] as const) {
    const where = `${path}?${query}`;
    await open(page, origin + where);
    const { article, column } = layout(page);
    assert.ok(
      await article.locator('.typeset h2').first().isVisible(),
      `${where} has headings to list`
    );
    assert.equal(await column.count(), 0, `${where} has no right column`);
    const free = await page.locator('[data-duxt-page-columns]').boundingBox();
    const box = await article.boundingBox();
    assert.ok(free && box, `${where} has an article to measure`);
    const before = box.x - free.x;
    const after = free.x + free.width - box.x - box.width;
    assert.ok(
      before > 0 && Math.abs(before - after) <= 1,
      `${where} centres its article: ${before}px before it, ${after}px after it`
    );
    await assertEditUnderText(page, where);
  }

  await open(page, `${origin}/docs/without-contents`);
  assert.ok(
    await layout(page)
      .column.getByRole('navigation', { name: 'Community', exact: true })
      .isVisible(),
    'Aside links keep the right column where a page turns its outline off'
  );
}

/** Both titles start at one position, opened directly and followed from a link. */
async function checkTitleStays(
  page: Page,
  origin: string,
  bare: string,
  outlined: string
) {
  const titleLeft = async (outline: boolean) => {
    const contents = layout(page).column.locator('a[href^="#"]');
    assert.equal(
      (await contents.count()) > 0,
      outline,
      `${page.url()} ${outline ? 'has' : 'has no'} outline`
    );
    const box = await page.getByRole('heading', { level: 1 }).boundingBox();
    assert.ok(box, `${page.url()} has a title to measure`);
    return box.x;
  };
  for (const width of [1440, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    const lefts: Record<string, number> = {};
    for (const [from, to] of [
      [bare, outlined],
      [outlined, bare]
    ] as const) {
      await open(page, `${origin}${from}?${NO_LINKS}`);
      lefts[`${from} opened directly`] = await titleLeft(from === outlined);
      const title = await page.getByRole('heading', { level: 1 }).textContent();
      await page
        .locator(
          `:is([data-duxt-sidebar-column], [data-wiki-sidebar]) a[href="${to}"]:visible`
        )
        .first()
        .click();
      await page.waitForURL((url) => url.pathname === to);
      await page
        .getByRole('heading', { level: 1 })
        .filter({ hasNotText: title!.trim() })
        .waitFor();
      lefts[`${to} followed from ${from}`] = await titleLeft(to === outlined);
    }
    const values = Object.values(lefts);
    assert.ok(
      Math.max(...values) - Math.min(...values) <= 1,
      `The title moves at ${width}px: ${JSON.stringify(lefts)}`
    );
  }
}
