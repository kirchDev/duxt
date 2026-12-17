import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { hydrated } from './browser.ts';

export async function checkCopyPage(page: Page, origin: string) {
  const path = '/de-DE/docs/v2.x/versions';
  assert.equal((await page.goto(origin + path))?.status(), 200);
  await hydrated(page);
  await page
    .getByRole('button', { name: 'Weitere Wege, diese Seite zu kopieren' })
    .click();

  const menu = page.getByRole('menu');
  const assistants = menu.getByRole('group', {
    name: 'KI zu dieser Seite fragen'
  });
  assert.ok(
    await assistants
      .getByText('KI zu dieser Seite fragen', { exact: true })
      .isVisible(),
    'The assistant group has a visible heading'
  );
  assert.equal(await menu.getByRole('separator').count(), 1);
  assert.deepEqual(await assistants.getByRole('menuitem').allInnerTexts(), [
    'In ChatGPT öffnen',
    'In Claude öffnen',
    'In Perplexity öffnen'
  ]);
  assert.equal(
    await menu
      .getByRole('menuitem', { name: 'Als Markdown ansehen' })
      .getAttribute('href'),
    `${path}.md`
  );

  const context = page.context();
  const destination = 'https://www.perplexity.ai/search?*';
  await context.route(destination, (route) => route.fulfill({ status: 204 }));
  try {
    const [request] = await Promise.all([
      context.waitForEvent('request', {
        predicate: (request) =>
          request.url().startsWith('https://www.perplexity.ai/search?'),
        timeout: 5000
      }),
      assistants.getByRole('menuitem', { name: 'In Perplexity öffnen' }).click()
    ]);
    assert.equal(
      new URL(request.url()).searchParams.get('q'),
      `Lies ${origin}${path}.md, damit ich dir dazu Fragen stellen kann.`
    );
  } finally {
    await context.unroute(destination);
  }
}
