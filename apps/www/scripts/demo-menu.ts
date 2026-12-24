import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import type { Browser, Locator } from 'playwright-core';
import { hydrated, type Page } from './browser.ts';

/** The Menu in its order; the locales differ only in the last three names. */
const AREAS = [
  '/docs',
  '/openapi',
  '/bruno',
  '/wiki',
  '/changelog',
  '/terraform',
  '/showcase'
];
const LOCALES = [
  { root: '', images: 'Images', diagrams: 'Diagrams', nested: 'Nested menu' },
  {
    root: '/de-DE',
    images: 'Bilder',
    diagrams: 'Diagramme',
    nested: 'Verschachteltes Menü'
  },
  {
    root: '/es-ES',
    images: 'Imágenes',
    diagrams: 'Diagramas',
    nested: 'Menú anidado'
  },
  {
    root: '/fr-FR',
    images: 'Images',
    diagrams: 'Diagrammes',
    nested: 'Menu imbriqué'
  },
  {
    root: '/pt-PT',
    images: 'Imagens',
    diagrams: 'Diagramas',
    nested: 'Menu aninhado'
  }
];
type Locale = (typeof LOCALES)[number];
const NESTED = ['API', 'Wiki', 'Changelog'];
const DIRECT = [
  ['Images', '/docs/images'],
  ['Diagrams', '/docs/diagrams']
] as const;

const LUCIDE = createRequire(import.meta.url)(
  '@iconify-json/lucide/icons.json'
) as { icons: Record<string, { body: string }> };
/** The shapes of the icons this check names; the page draws them inline. */
const SHAPES = ['image', 'workflow', 'list-tree', 'chevron-right'].map(
  (name) => ({ name, body: LUCIDE.icons[name]!.body })
);

/** Every row of one open menu level: its icons and where its label begins. */
function read(rows: Locator) {
  return rows.evaluateAll((elements, shapes) => {
    // The browser writes the same shape back in its own spelling.
    const shape = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const names = new Map(
      shapes.map(({ name, body }) => {
        shape.innerHTML = body;
        return [shape.innerHTML, name];
      })
    );
    return elements.map((row) => {
      const texts = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      let text = texts.nextNode();
      while (text && !text.nodeValue!.trim()) text = texts.nextNode();
      const range = document.createRange();
      range.selectNodeContents(text!);
      const label = range.getClientRects()[0]!;
      const icons = [...row.querySelectorAll('.iconify')].map((icon) => {
        const box = icon.getBoundingClientRect();
        return {
          name: names.get(icon.innerHTML),
          left: box.left,
          right: box.right,
          drawn:
            icon.checkVisibility() &&
            box.width > 0 &&
            box.height > 0 &&
            icon.childElementCount > 0
        };
      });
      return {
        name: row.textContent!.trim(),
        href: row.getAttribute('href'),
        left: label.left,
        leading: icons.filter(({ right }) => right <= label.left),
        trailing: icons.filter(({ left }) => left >= label.right)
      };
    });
  }, SHAPES);
}

/** One label edge for the whole level, behind one leading icon per row. */
async function assertMenu(rows: Locator, locale: Locale, where: string) {
  const { root, images, diagrams, nested } = locale;
  const drawn = await read(rows);
  assert.deepEqual(
    drawn.map(({ href }) => href),
    [
      ...AREAS.map((path) => root + path),
      `${root}/docs/images`,
      `${root}/docs/diagrams`,
      null
    ],
    `${where}: destinations`
  );
  assert.deepEqual(
    drawn.slice(-3).map(({ name, leading, trailing }) => ({
      name,
      leading: leading.map((icon) => icon.name),
      trailing: trailing.map((icon) => icon.name)
    })),
    [
      { name: images, leading: ['image'], trailing: [] },
      { name: diagrams, leading: ['workflow'], trailing: [] },
      {
        name: nested,
        leading: ['list-tree'],
        trailing: ['chevron-right']
      }
    ],
    `${where}: the last three rows`
  );
  const [first] = drawn;
  for (const row of drawn) {
    const at = `${where}: ${JSON.stringify(row)}`;
    assert.equal(row.leading.length, 1, `${at} has one leading icon`);
    assert.ok(
      [...row.leading, ...row.trailing].every((icon) => icon.drawn),
      `${at} draws its icons`
    );
    assert.ok(
      Math.abs(row.leading[0]!.left - first!.leading[0]!.left) <= 0.5,
      `${at} moves its icon`
    );
    assert.ok(
      Math.abs(row.left - first!.left) <= 0.5,
      `${at} starts its label ${row.left - first!.left}px off ${first!.name}`
    );
  }
}

const focused = (locator: Locator) =>
  locator.evaluate((element) => document.activeElement === element);

/** Opens a page, then waits until the header sits under the pinned notice. */
async function visit(page: Page, url: string) {
  const response = await page.goto(url);
  assert.equal(response?.status(), 200, url);
  await hydrated(page);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForFunction(
    () => {
      const notice = document.querySelector(
        '[role="status"]:has(> [data-duxt-announcement])'
      );
      const header = document.querySelector('header');
      return (
        notice &&
        header &&
        Math.abs(
          header.getBoundingClientRect().top -
            notice.getBoundingClientRect().bottom
        ) <= 1
      );
    },
    undefined,
    { timeout: 10_000 }
  );
}

/** A panel that still grows or slides has its labels somewhere else. */
async function still(panel: Locator) {
  await panel.waitFor();
  await panel.evaluate((element) =>
    Promise.all(element.getAnimations().map((animation) => animation.finished))
  );
}

async function checkDropdown(page: Page, origin: string) {
  const trigger = page
    .locator('header')
    .first()
    .locator('nav')
    .getByRole('button', { name: 'Menu', exact: true });
  const menus = page.getByRole('menu');
  const menu = menus.first();
  const nested = menu.getByRole('menuitem', {
    name: 'Nested menu',
    exact: true
  });
  const child = menus
    .last()
    .getByRole('menuitem', { name: NESTED[0], exact: true });
  const open = async (root: string) => {
    await visit(page, `${origin}${root}/showcase`);
    await trigger.click();
    await still(menu);
  };

  for (const locale of LOCALES) {
    await open(locale.root);
    await assertMenu(
      menu.getByRole('menuitem'),
      locale,
      `Dropdown, ${locale.root || '/'}`
    );
  }

  await open('');
  await nested.click();
  await child.waitFor();
  assert.deepEqual(
    (await read(menus.last().getByRole('menuitem'))).map(({ name }) => name),
    NESTED,
    'Dropdown: Nested menu opens with its children on a click'
  );

  await open('');
  await nested.press('ArrowRight');
  await child.waitFor();
  assert.ok(
    await focused(child),
    'Dropdown: ArrowRight moves into Nested menu'
  );
  await child.press('ArrowLeft');
  await child.waitFor({ state: 'hidden' });
  assert.ok(
    await focused(nested),
    'Dropdown: ArrowLeft returns to Nested menu'
  );
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden' });
  assert.ok(await focused(trigger), 'Dropdown: Escape returns to Menu');

  for (const [name, path] of DIRECT) {
    await open('');
    await menu.getByRole('menuitem', { name, exact: true }).click();
    await page.waitForURL(origin + path);
  }
}

async function checkSheet(page: Page, origin: string) {
  const header = page.locator('header').first();
  const sheet = page.getByRole('dialog');
  const level = sheet
    .locator('div:has(> [data-duxt-sheet-level-title])')
    .last();
  const rows = level.locator(':scope > ul > li > :is(a, button)');
  const open = async (root: string) => {
    await visit(page, `${origin}${root}/showcase`);
    await header
      .locator('[data-duxt-header-brand]')
      .locator('xpath=..')
      .getByRole('button')
      .click();
    await sheet.getByRole('button', { name: 'Menu', exact: true }).click();
    await still(level);
  };

  for (const locale of LOCALES) {
    await open(locale.root);
    await assertMenu(rows, locale, `Mobile sheet, ${locale.root || '/'}`);
  }

  await open('');
  const nested = sheet.getByRole('button', {
    name: 'Nested menu',
    exact: true
  });
  const title = sheet
    .locator('[data-duxt-sheet-level-title]')
    .getByText('Nested menu', { exact: true });
  const back = level.getByRole('button', { name: 'Back', exact: true });
  await nested.tap();
  await title.waitFor();
  assert.deepEqual(
    (await read(rows)).map(({ name }) => name),
    NESTED,
    'Mobile sheet: Nested menu opens with its children on a tap'
  );
  assert.ok(await focused(back), 'Mobile sheet: the new level focuses Back');
  await back.tap();
  await title.waitFor({ state: 'detached' });
  assert.ok(await focused(nested), 'Mobile sheet: Back returns to Nested menu');

  for (const [name, path] of DIRECT) {
    await open('');
    await level.getByRole('link', { name, exact: true }).tap();
    await page.waitForURL(origin + path);
  }
}

/**
 * The demo's Menu: every row has a leading icon and one label edge, in the
 * header's dropdown and in the mobile sheet, and each row still opens.
 */
export async function checkDemoMenu(browser: Browser, origin: string) {
  await Promise.all(
    [
      { check: checkDropdown, width: 1440, hasTouch: false },
      { check: checkSheet, width: 390, hasTouch: true }
    ].map(async ({ check, width, hasTouch }) => {
      const context = await browser.newContext({
        locale: 'en-GB',
        hasTouch,
        viewport: { width, height: 900 }
      });
      try {
        await check(await context.newPage(), origin);
      } finally {
        await context.close();
      }
    })
  );
  console.log(
    'Demo Menu (#601): all ten rows share one icon and one label edge in five locales, in the dropdown and the mobile sheet; Images and Diagrams open directly, and Nested menu opens and returns focus.'
  );
}
