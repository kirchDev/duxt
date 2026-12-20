import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';

export const WIKI_READING_ROUTE = '/de-DE/wiki';

export const WIKI_DEMO_ROUTES = [
  '/wiki/lumen-harbour',
  '/wiki/category/beacons'
];

export const WIKI_DEMO_SHOWCASE_ROUTES = [
  ...WIKI_DEMO_ROUTES,
  '/wiki/beacon-register',
  '/wiki/crown',
  '/wiki/wanted',
  WIKI_READING_ROUTE,
  '/de-DE/wiki/lumen-harbour'
];

export async function assertWikiReadingLayout(page: Page, centred: boolean) {
  const layout = page.locator('[data-wiki-layout]');
  const sidebar = layout.locator('[data-wiki-sidebar]');
  const article = layout.locator('article');
  const outline = layout.locator('nav:has(a[href="#am-hafen-beginnen"])');
  const action = layout.locator(
    'a[href*="/edit/main/apps/demo/content/wiki-de/index.md"]:visible'
  );

  assert.ok(await sidebar.isVisible(), 'wiki navigation is visible by default');
  assert.ok(
    await sidebar.locator('a[href="/de-DE/wiki/lumen-harbour"]').isVisible(),
    'wiki navigation lists the fallback article in the reader’s locale'
  );
  const category = sidebar.locator('a[href="/de-DE/wiki/category/beacons"]');
  if (!(await category.isVisible())) {
    await sidebar.getByRole('button', { name: 'Category', exact: true }).click({
      timeout: 2_000
    });
  }
  assert.ok(await category.isVisible(), 'wiki navigation lists the category');
  assert.ok(
    await sidebar
      .locator('a[href="/de-DE/wiki/category/lumen-guide"]')
      .isVisible(),
    'wiki navigation lists the generated category in the reader’s locale'
  );
  assert.ok(await outline.isVisible(), 'the German heading outline is visible');
  assert.ok(await action.isVisible(), 'the German edit action is visible');
  const [shell, left, prose, right, edit] = await Promise.all(
    [layout, sidebar, article, outline, action].map((element) =>
      element.boundingBox()
    )
  );
  assert.ok(
    shell && left && prose && right && edit,
    'all columns have geometry'
  );
  const available = await page.evaluate(() => document.body.clientWidth);
  const expected = centred ? 1440 : available;
  assert.ok(
    Math.abs(shell.width - expected) < 1,
    `shell width ${shell.width}px, expected ${expected}px`
  );
  assert.ok(
    Math.abs(shell.x - (available - expected) / 2) < 1,
    'shell is centred'
  );
  assert.ok(
    left.x >= shell.x && left.x + left.width < prose.x,
    'navigation is to the left of the article'
  );
  assert.ok(
    prose.x + prose.width < right.x &&
      right.x + right.width <= shell.x + shell.width,
    'outline is to the right of the article and inside the shell'
  );
  assert.ok(
    Math.abs(prose.width - 768) < 1,
    `article has the docs reading width (measured ${prose.width}px)`
  );
  assert.ok(
    edit.x >= right.x &&
      edit.x + edit.width <= right.x + right.width &&
      edit.y >= right.y + right.height,
    'edit action sits below the outline in the right column'
  );
}

/** Check the reader-facing demo through rendered output, alongside axe. */
export function assertWikiDemo(document: Document, route: string) {
  if (!WIKI_DEMO_SHOWCASE_ROUTES.includes(route)) return;
  assert.ok(
    document.querySelector('[data-wiki-layout]'),
    `${route}: wiki layout`
  );
  assert.ok(
    document.querySelector('[data-wiki-article]'),
    `${route}: wiki article`
  );
  assert.equal(
    document.querySelectorAll('main h1').length,
    1,
    `${route}: one title`
  );

  if (route === '/wiki/lumen-harbour') {
    const article = document.querySelector('main article')!;
    const contents = document.querySelector('main nav:has(a[href="#arrival"])');
    const heading = article.querySelector('#arrival');
    assert.ok(contents, 'harbour contents link');
    assert.ok(
      heading && !article.contains(contents),
      'contents sit outside the prose and link to a rendered heading'
    );
    assert.ok(
      article.querySelector('[data-infobox] img[src="/favicon.svg"]'),
      'harbour facts use the duxt logo'
    );
    assert.ok(
      article.querySelector('[data-wiki-navbox] a[href="/wiki/crown-light"]'),
      'navbox contains the guide’s beacons'
    );
    assert.ok(
      article.querySelector(
        '[data-wiki-backlinks] a[href="/wiki/beacon-ridge"]'
      ),
      'other guide articles link back to the harbour'
    );
    const citation = article.querySelector<HTMLAnchorElement>(
      'a[data-footnote-ref]'
    );
    assert.ok(citation, 'harbour prose cites a source note');
    assert.ok(
      document
        .getElementById(citation.hash.slice(1))
        ?.querySelector('a[data-footnote-backref]'),
      'source note links back to the prose'
    );
  }

  if (route === '/wiki/category/beacons') {
    const category = document.querySelector('[data-wiki-category]');
    assert.ok(
      category?.querySelector('a[href="/wiki/crown-light"]'),
      'beacon category lists Crown Light'
    );
    assert.ok(
      category?.querySelector('a[href="/wiki/reed-light"]'),
      'beacon category lists Reed Light'
    );
  }

  if (route === '/wiki/beacon-register') {
    const query = document.querySelector('[data-infobox-query]');
    assert.ok(
      query?.querySelector('tbody a[href="/wiki/crown-light"]'),
      'structured query returns Crown Light'
    );
    assert.ok(
      query?.querySelector('tbody a[href="/wiki/reed-light"]'),
      'structured query returns Reed Light'
    );
  }

  if (route === '/wiki/crown')
    assert.ok(
      document.querySelector('[data-wiki-disambiguation]'),
      'Crown renders as disambiguation'
    );

  if (route === '/wiki/wanted')
    assert.ok(
      document.querySelector('[data-wiki-sidebar]') &&
        document.querySelector('[data-wiki-wanted]'),
      'wanted pages render with wiki navigation'
    );

  if (route === '/de-DE/wiki') {
    assert.ok(
      document.querySelector('main a[href="/de-DE/wiki/lumen-harbour"]'),
      'German introduction leads to the fallback article'
    );
    assert.ok(
      !document
        .querySelector('main [role="status"]')
        ?.textContent?.includes('Diese Seite ist noch nicht'),
      'German introduction is translated'
    );
  }

  if (route === '/de-DE/wiki/lumen-harbour') {
    assert.equal(
      document.querySelector('main h1')?.textContent?.trim(),
      'Lumen Harbour'
    );
    assert.ok(
      document
        .querySelector('main [role="status"]')
        ?.textContent?.includes(
          'Diese Seite ist noch nicht in deiner Sprache verfügbar'
        ),
      'German reader sees the English fallback notice'
    );
  }
}
