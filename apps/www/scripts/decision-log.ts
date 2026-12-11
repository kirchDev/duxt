/**
 * #265 on the built site: an `adr` folder is one entry that opens its log.
 *
 * Read from the `/checkout` edition, the working tree, whose log is
 * `docs/99.adr/index.md`. The site places it in "Contributing"; the other ways to
 * place or list it come from the fixture layer (`sidebar-modes.ts`).
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { hydrated } from './browser.ts';

const LOG = '/checkout/adr';
const HOME = '/checkout/contributing';
const RECORD = `${LOG}/0001-build-duxt-as-a-layer-carrying-a-module`;
/** The log's name, as the entry and as the page, per locale segment. */
const NAMES = {
  '': 'Decisions',
  '/de-DE': 'Entscheidungen',
  '/es-ES': 'Decisiones',
  '/fr-FR': 'Décisions',
  '/pt-PT': 'Decisões'
};

/** Every link of one sidebar into the log's folder. */
const entries = (page: Page, root = '[data-duxt-sidebar]') =>
  page.locator(`${root} a[href*="${LOG}"]`).evaluateAll((links) =>
    links.map((link) => ({
      name: link.textContent?.trim(),
      href: link.getAttribute('href'),
      current: link.getAttribute('aria-current'),
      group: link
        .closest('[data-duxt-sidebar-group]')
        ?.getAttribute('data-duxt-sidebar-group')
    }))
  );

const crumbs = (page: Page) =>
  page
    .locator('main nav a[href], main nav [aria-current="page"]')
    .evaluateAll((items) =>
      items
        .filter((item) => item.closest('[data-slot="breadcrumb"]'))
        .map((item) => item.getAttribute('href') ?? 'page')
    );

export async function checkDecisionLog(page: Page, origin: string) {
  const open = async (path: string, mode = '') => {
    await page.goto(
      `${origin}${path}${mode ? `?fixture-sidebar=${mode}` : ''}`
    );
    await hydrated(page);
  };

  for (const [locale, name] of Object.entries(NAMES)) {
    const entry = { name, href: `${locale}${LOG}`, group: HOME };

    await open(`${locale}${LOG}`);
    assert.equal((await page.locator('h1').textContent())?.trim(), name);
    assert.deepEqual(await entries(page), [{ ...entry, current: 'page' }]);

    const moved = await fetch(`${origin}${locale}${LOG}/decision-log`, {
      redirect: 'manual'
    });
    assert.deepEqual(
      [moved.status, moved.headers.get('location')],
      [301, `${locale}${LOG}`],
      `${locale}${LOG}/decision-log moves to the log`
    );

    await open(`${locale}${RECORD}`);
    assert.deepEqual(
      await entries(page),
      [{ ...entry, current: 'true' }],
      `${locale}${RECORD} marks the log`
    );
    assert.deepEqual(
      await crumbs(page),
      [`${locale}${HOME}/repository`, `${locale}${LOG}`, 'page'],
      `${locale}${RECORD} leads back to the log`
    );
    assert.ok(
      (await page.locator('[data-duxt-sidebar-group$="/writing"]').count()) > 0,
      `${locale}${RECORD} keeps the other groups`
    );
  }

  // The released docs draw the same entry, also the releases before #265,
  // whose log is a page inside the folder.
  await open('/contributing/repository');
  const released = page.locator(
    '[data-duxt-sidebar-group="/contributing"] a[href^="/adr"]'
  );
  assert.deepEqual(
    (await released.allInnerTexts()).map((name) => name.trim()),
    ['Decisions']
  );
  await released.click();
  await page.waitForURL((url) => url.pathname.startsWith('/adr'));
  await page
    .locator(
      '[data-duxt-sidebar-group="/contributing"] a[href="/adr"][aria-current]'
    )
    .waitFor();
  assert.equal(await released.count(), 1);

  const only = { name: 'Decisions', href: LOG, current: 'true' };

  // In no section: the log is one of its own, after the others.
  await open(RECORD, 'log-unlisted');
  assert.deepEqual(await entries(page), [{ ...only, group: LOG }]);
  assert.equal(
    await page
      .locator('[data-duxt-sidebar-group]')
      .last()
      .getAttribute('data-duxt-sidebar-group'),
    LOG
  );

  // One section at a time, and no sections at all.
  for (const mode of ['picker', 'folders-open']) {
    await open(RECORD, mode);
    assert.deepEqual(
      await entries(page),
      [{ ...only, group: undefined }],
      `${mode}: the sidebar marks the log`
    );
  }

  // Off: the records are listed, the open one marked.
  await open(RECORD, 'log-off');
  const listed = await entries(page);
  assert.ok(listed.length > 10, 'decisionLog: false lists the records');
  assert.deepEqual(
    listed.filter((item) => item.current).map((item) => item.href),
    [RECORD]
  );

  // The phone's sheet draws the same entry.
  const size = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 800 });
  await open(RECORD);
  await page
    .getByRole('button', { name: 'Open navigation', exact: true })
    .click();
  await page.locator('[data-duxt-sheet-scope]').waitFor();
  assert.deepEqual(await entries(page, '[data-duxt-sheet-scope]'), [
    { ...only, group: HOME }
  ]);
  if (size) await page.setViewportSize(size);

  console.log(
    `Decision log (#265): one entry in ${Object.keys(NAMES).length} languages, marked on its records, inside a section, as one, in the picker, without sections and in the sheet.`
  );
}
