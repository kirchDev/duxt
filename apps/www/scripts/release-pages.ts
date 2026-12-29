/**
 * #270 on the built site: the pages of a split changelog offer no edit link,
 * no right column and no "On this page", and a release names its date and its
 * diff below the title.
 *
 * The flat changelog and a written page are read with the same selectors and
 * must still have all of it, so a selector that stopped matching fails here
 * instead of passing for a page without the thing.
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { hydrated } from './browser.ts';

/** What the document holds, at whatever width it is shown. */
const shell = (page: Page) =>
  page.evaluate(() => {
    const count = (selector: string, text?: RegExp) =>
      [...document.querySelectorAll(selector)].filter(
        (element) => !text || text.test(element.textContent?.trim() ?? '')
      ).length;

    return {
      source: count('a', /^(Edit this page|View source)$/) > 0,
      contents: count('nav[aria-label="On this page"]') > 0,
      aside: count('main a', /^Star on GitHub/) > 0,
      control: count('[data-duxt-outline]') > 0
    };
  });

export async function checkReleasePages(
  page: Page,
  origin: string,
  demoOrigin: string
) {
  const none = { source: false, contents: false, aside: false, control: false };
  const all = { source: true, contents: true, aside: true, control: true };
  const mismatches: string[] = [];
  const listen = (message: { text(): string }) => {
    if (/hydration/i.test(message.text())) mismatches.push(message.text());
  };
  page.on('console', listen);

  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [path, expected] of [
    ['/releases', none],
    ['/releases/v0.15.0', none],
    ['/demo/changelog', none],
    ['/demo/changelog/v0.5.0', none],
    ['/demo/changelog-flat', all],
    ['/getting-started/installation', all]
  ] as const) {
    const host = path.startsWith('/demo/') ? demoOrigin : origin;
    const response = await page.goto(
      `${host}${path.replace(/^\/demo\//, '/')}`
    );
    assert.equal(response?.status(), 200, `${path} serves`);
    await hydrated(page);
    assert.deepEqual(await shell(page), expected, `The shell of ${path}`);
  }

  // The date and the diff, in the header and in the reader's language. The
  // server sends them, so they are there without JavaScript.
  for (const [path, released, compare] of [
    ['/changelog/v0.5.0', 'Released on 8 Sept 2026', 'Compare changes'],
    [
      '/de-DE/changelog/v0.5.0',
      'Veröffentlicht am 08.09.2026',
      'Änderungen vergleichen'
    ]
  ] as const) {
    const html = await (await fetch(`${demoOrigin}${path}`)).text();
    assert.ok(html.includes(released), `${path} is served with its date`);

    await page.goto(`${demoOrigin}${path}`);
    await hydrated(page);
    const facts = page.locator('main header:has(h1) [data-duxt-release]');
    const date = facts.locator('time');
    assert.equal((await date.textContent())?.trim(), released);
    assert.equal(await date.getAttribute('datetime'), '2026-09-08');
    assert.equal(
      await facts
        .getByRole('link', { name: compare, exact: true })
        .getAttribute('href'),
      'https://github.com/kirchDev/duxt/compare/v0.4.1...v0.5.0'
    );
    const title = await page.locator('main h1').boundingBox();
    const row = await facts.boundingBox();
    assert.ok(
      title && row && row.y >= title.y + title.height,
      `${path} shows the date and the diff below the title`
    );
  }

  // The overview is no release, so it has neither.
  await page.goto(`${demoOrigin}/changelog`);
  assert.equal(await page.locator('[data-duxt-release]').count(), 0);

  // Both presentations open with the same introduction, and it links each one
  // to the other in the reader's language.
  for (const [path, prefix] of [
    ['/changelog', ''],
    ['/changelog-flat', ''],
    ['/de-DE/changelog', '/de-DE']
  ] as const) {
    await page.goto(`${demoOrigin}${path}`);
    await hydrated(page);
    const links = await page
      .locator('main a:has(code)')
      .evaluateAll((elements) =>
        elements
          .map((element) => [
            element.textContent?.trim(),
            element.getAttribute('href')
          ])
          .filter(([text]) => text?.startsWith('/changelog'))
      );
    assert.deepEqual(
      links,
      [
        ['/changelog', `${prefix}/changelog`],
        ['/changelog-flat', `${prefix}/changelog-flat`]
      ],
      `The introduction of ${path} links both presentations`
    );
  }
  // The last page read is the German overview.
  await page
    .locator('main')
    .getByRole('link', { name: '/changelog-flat', exact: true })
    .click();
  await page.waitForURL(`${demoOrigin}/de-DE/changelog-flat`);
  await page.locator('main article h1').first().waitFor();

  // On a phone a release has no headings to follow, so it marks no outline
  // and the header shows no button for one; the sheet still opens on the
  // reader's scope.
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(`${demoOrigin}/changelog/v0.5.0`);
  await hydrated(page);
  assert.equal(await page.locator('[data-duxt-outline]').count(), 0);
  await page
    .getByRole('button', { name: 'Open navigation', exact: true })
    .click();
  await page
    .locator('[data-mobile="true"][role="dialog"] [data-duxt-sheet-scope]')
    .waitFor();

  page.off('console', listen);
  assert.deepEqual(mismatches, [], 'Release pages hydrate as served');
  console.log(
    'Release pages: no edit link, right column or contents; date and diff below the title.'
  );
}
