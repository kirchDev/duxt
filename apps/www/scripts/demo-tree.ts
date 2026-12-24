import assert from 'node:assert/strict';
import type { Browser, Locator } from 'playwright-core';
import { hydrated } from './browser.ts';

const GROUP = '[data-duxt-sidebar-group="/docs"]';
const ARRIVAL = '/docs/nesting/harbour/arrival';
/** `DuxtNavigation` steps each level in by 0.875rem. */
const STEP = 14;
const places = [
  { name: 'sidebar', width: 1440, tree: '[data-duxt-sidebar]' },
  { name: 'mobile Pages list', width: 390, tree: '[data-duxt-sheet-scope]' }
];

/** The Docs group as drawn: its heading and every visible row below it. */
function read(group: Locator) {
  return group.evaluate((element) => {
    const heading = element.querySelector(':scope > [data-state] > button')!;
    const probe = document.createElement('span');
    probe.style.color = 'var(--primary)';
    element.append(probe);
    const primary = getComputedStyle(probe).color;
    probe.remove();

    const rows = [...element.querySelectorAll(':scope ul :is(a, button)')]
      .filter((row) => row.checkVisibility())
      .map((row) => {
        const title = row.querySelector('[data-duxt-navigation-title]')!;
        const badge = title.querySelector('[data-duxt-since]');
        const label = title.cloneNode(true) as Element;
        label.querySelector('[data-duxt-since]')?.remove();

        const texts = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
        let text = texts.nextNode();
        while (text && !text.nodeValue!.trim()) text = texts.nextNode();
        const range = document.createRange();
        range.selectNodeContents(text!);

        const style = getComputedStyle(row);
        let depth = 0;
        for (
          let folder = row
            .closest('li')!
            .parentElement!.closest('[data-duxt-navigation-folder]');
          folder && element.contains(folder);
          folder = folder.parentElement!.closest(
            '[data-duxt-navigation-folder]'
          )
        )
          depth++;
        return {
          name: label.textContent!.replace(/\s+/g, ' ').trim(),
          depth,
          start: range.getClientRects()[0]!.left,
          // Where the row's content begins: a label further in leaves a gap.
          edge:
            row.getBoundingClientRect().left +
            parseFloat(style.borderLeftWidth) +
            parseFloat(style.paddingLeft),
          leading: [...row.children].indexOf(title),
          arrow: row.lastElementChild!.matches('.iconify'),
          expanded: row.getAttribute('aria-expanded'),
          current: row.getAttribute('aria-current'),
          lit: style.color === primary,
          since: badge?.getAttribute('aria-label')?.trim()
        };
      });
    return {
      headingIcon: heading.firstElementChild!.matches('.iconify:not(:empty)'),
      rows
    };
  });
}

type Row = Awaited<ReturnType<typeof read>>['rows'][number];

/** The rows of one depth share one label edge, a step inside the one above. */
function assertAligned(rows: Row[], levels: string[][], where: string) {
  const start = rows.find((row) => row.depth === 0)?.start;
  assert.ok(start, `${where}: the Docs group lists its pages`);
  for (const [depth, names] of levels.entries())
    for (const name of names)
      assert.ok(
        rows.some((row) => row.name === name && row.depth === depth),
        `${where}: ${name} is missing at depth ${depth}`
      );
  assert.equal(
    Math.max(...rows.map((row) => row.depth)),
    levels.length - 1,
    `${where}: open levels`
  );
  for (const row of rows) {
    const at = `${where}: ${row.name}`;
    assert.equal(row.leading, 0, `${at} has something before its label`);
    assert.ok(
      Math.abs(row.start - row.edge) <= 0.5,
      `${at} leaves ${row.start - row.edge}px before its label`
    );
    assert.ok(
      Math.abs(row.start - start - row.depth * STEP) <= 0.5,
      `${at} starts ${row.start - start}px in at depth ${row.depth}`
    );
    assert.equal(row.arrow, row.expanded !== null, `${at}: disclosure arrow`);
  }
}

/**
 * The demo's Docs tree names its pages without icons: the labels of one
 * depth line up, in the sidebar and in the mobile sheet.
 */
export async function checkDemoTree(browser: Browser, origin: string) {
  const top = ['Images', 'Comparison table', 'Markdown math', 'Nested folders'];
  await Promise.all(
    places.map(async ({ name, width, tree }) => {
      const context = await browser.newContext({
        locale: 'en-GB',
        viewport: { width, height: 900 }
      });
      try {
        const page = await context.newPage();
        const group = page.locator(`${tree} ${GROUP}`);
        const open = async (path: string) => {
          const response = await page.goto(origin + path);
          assert.equal(response?.status(), 200, path);
          await hydrated(page);
          if (width < 1024)
            await page
              .getByRole('button', { name: 'Open navigation', exact: true })
              .click();
          await group.waitFor();
          await page.evaluate(() => document.fonts.ready.then(() => undefined));
        };
        const folder = (title: string, expanded: boolean) =>
          group.getByRole('button', {
            name: new RegExp(`^${title}\\b`),
            expanded
          });

        await open('/docs');
        const docs = await read(group);
        assertAligned(docs.rows, [top], `/docs, ${name}`);
        assert.ok(
          docs.headingIcon,
          `/docs, ${name}: the Docs heading keeps its icon`
        );
        assert.equal(
          await page
            .locator('main a[href="/docs/images"]')
            .filter({ has: page.locator('[data-slot="card-title"]') })
            .locator('.iconify:not(:empty)')
            .count(),
          1,
          `/docs, ${name}: the Images card keeps its icon`
        );

        await open(ARRIVAL);
        const nested = await read(group);
        const where = `${ARRIVAL}, ${name}`;
        assertAligned(
          nested.rows,
          [top, ['Harbour', 'Ridge'], ['Arrival', 'Moorings']],
          where
        );
        assert.deepEqual(
          nested.rows
            .filter((row) => row.current || row.lit)
            .map(({ name, current, lit }) => ({ name, current, lit })),
          [{ name: 'Arrival', current: 'page', lit: true }],
          `${where}: only the current page is marked`
        );
        assert.deepEqual(
          nested.rows
            .filter((row) => row.since)
            .map(({ name, since }) => ({ name, since })),
          [
            { name: 'Harbour', since: 'New in v3.1.0' },
            { name: 'Moorings', since: 'New in v3.2.0' }
          ],
          `${where}: New badges`
        );

        await folder('Ridge', false).click();
        await folder('Ridge', true).waitFor();
        await group
          .getByRole('link', { name: 'Moorings' })
          .waitFor({ state: 'detached' });
        assertAligned(
          (await read(group)).rows,
          [top, ['Harbour', 'Ridge'], ['Hill path', 'Beacon']],
          `${where}, Ridge opened`
        );
      } finally {
        await context.close();
      }
    })
  );
  console.log(
    'Demo tree: Docs labels share one edge per depth without page icons, in the sidebar and the mobile Pages list.'
  );
}
