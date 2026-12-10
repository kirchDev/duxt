import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { hydrated } from './browser.ts';

export async function checkDocsPageInfo(page: Page, origin: string) {
  const response = await page.goto(
    `${origin}/demo/nesting/harbour/arrival?fixture-aside=empty`
  );
  assert.equal(response?.status(), 200, 'The heading-less docs page loads');
  await hydrated(page);

  const article = page.getByRole('article');
  const body = article.getByText('A page two levels below the section', {
    exact: false
  });
  assert.ok(await body.isVisible(), 'The fixture renders its article body');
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

  const edit = page.getByRole('link', { name: 'Edit this page', exact: true });
  assert.ok(await edit.isVisible(), 'The fixture has visible page information');
  assert.equal(
    await article
      .getByRole('link', { name: 'Edit this page', exact: true })
      .count(),
    1,
    'A page with no contents or aside links places its edit link under the article body'
  );
  const bodyBox = await body.boundingBox();
  const editBox = await edit.boundingBox();
  assert.ok(
    bodyBox && editBox && editBox.y >= bodyBox.y + bodyBox.height,
    'The edit link sits below the article text'
  );
  assert.equal(
    await page.locator('[data-duxt-page-columns] > :visible').count(),
    1,
    'The article is the only visible column'
  );
}
