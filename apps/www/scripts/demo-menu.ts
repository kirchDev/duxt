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

const WIDE = ['Mega columns', 'Mega grid', 'Mega panel', 'Mega images'];
/** Pages in a version other than the default, and the entry they belong to. */
const VERSIONED = [
  { path: '/v2.x/openapi', href: '/openapi' },
  { path: '/v2.x/openapi/consignments', href: '/openapi' },
  { path: '/de-DE/v2.x/openapi', href: '/de-DE/openapi' }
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

/** The rows of one open level that claim the page being read. */
const marked = (rows: Locator) =>
  rows.evaluateAll((elements) =>
    elements
      .filter((row) => row.hasAttribute('aria-current'))
      .map((row) => ({
        name: row.textContent!.trim(),
        href: row.getAttribute('href'),
        current: row.getAttribute('aria-current')
      }))
  );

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
  const triggers = page.locator('header').first().locator('nav');
  const trigger = triggers.getByRole('button', { name: 'Menu', exact: true });
  const menus = page.getByRole('menu');
  const menu = menus.first();
  const nested = menu.getByRole('menuitem', {
    name: 'Nested menu',
    exact: true
  });
  const child = menus
    .last()
    .getByRole('menuitem', { name: NESTED[0], exact: true });
  const open = async (root: string, path = '/showcase') => {
    await visit(page, `${origin}${root}${path}`);
    await trigger.click();
    await still(menu);
  };
  const colours = async (path: string) => {
    await visit(page, origin + path);
    return Promise.all(
      ['Menu', ...WIDE].map((name) =>
        triggers
          .getByRole('button', { name, exact: true })
          .evaluate((element) => getComputedStyle(element).color)
      )
    );
  };

  const highlighted = await colours('/openapi');
  assert.equal(
    new Set(highlighted).size,
    1,
    'Header, /openapi: all five menus share the highlight'
  );
  assert.ok(
    (await colours('/showcase'))
      .slice(1)
      .every((colour) => colour !== highlighted[0]),
    'Header, /showcase: no wide menu is highlighted'
  );
  assert.deepEqual(
    await colours('/v2.x/openapi'),
    highlighted,
    'Header, /v2.x/openapi: highlighted as on /openapi'
  );

  for (const { path, href } of VERSIONED) {
    await open('', path);
    assert.deepEqual(
      await marked(menu.getByRole('menuitem')),
      [{ name: 'OpenAPI', href, current: 'true' }],
      `Dropdown, ${path}: the marked entries`
    );
  }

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

/** The menu level on top; the ones below it stay in the document, inert. */
const topmost = (sheet: Locator) =>
  sheet.locator('div:has(> [data-duxt-sheet-level-title])').last();

async function checkSheet(page: Page, origin: string) {
  const header = page.locator('header').first();
  const sheet = page.getByRole('dialog');
  const level = topmost(sheet);
  const rows = level.locator(':scope > ul > li > :is(a, button)');
  const pages = sheet.locator('[data-duxt-sheet-scope]');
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
    assert.equal(
      await pages.count(),
      0,
      `Mobile sheet, ${locale.root}/showcase: no Pages list`
    );
  }

  await visit(page, `${origin}/wiki`);
  await page
    .getByRole('button', { name: 'Open navigation', exact: true })
    .tap();
  await still(sheet);
  assert.ok(
    await pages.locator('a[href="/wiki"]').isVisible(),
    'Mobile sheet, /wiki: the Pages list holds the Wiki'
  );

  const [{ path, href }] = VERSIONED;
  await visit(page, origin + path);
  await openTopLevel(page);
  await sheet.getByRole('button', { name: 'Menu', exact: true }).tap();
  await still(level);
  assert.deepEqual(
    await marked(rows),
    [{ name: 'OpenAPI', href, current: 'true' }],
    `Mobile sheet, ${path}: the marked entries`
  );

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

/** Opens the menu's top level; a page with a scope starts one level below it. */
async function openTopLevel(page: Page) {
  await page
    .locator('header')
    .first()
    .locator('[data-duxt-header-brand]')
    .locator('xpath=..')
    .getByRole('button')
    .tap();
  const sheet = page.getByRole('dialog');
  await still(sheet);
  const back = sheet.getByRole('button', { name: 'Back', exact: true });
  if (await back.isVisible()) await back.tap();
}

/** Takes one row of the Menu, as a reader on a phone does. */
async function follow(page: Page, name: string) {
  await openTopLevel(page);
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Menu', exact: true }).tap();
  await topmost(sheet).getByRole('link', { name, exact: true }).tap();
}

/** The page behind the new address is drawn, uncovered and scrolls. */
async function assertUsable(page: Page, url: string, title: string) {
  await page.waitForURL(url);
  // The address changes before the layouts swap. A panel the new header opens
  // appears once that header has mounted, which is after its page is drawn.
  await page
    .locator('main h1')
    .filter({ hasText: title })
    .first()
    .waitFor({ state: 'attached' });
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
  );
  await page
    .getByRole('dialog')
    .waitFor({ state: 'detached', timeout: 3000 })
    .catch(() => assert.fail('the panel is still open'));
  assert.ok(
    await page
      .locator('main')
      .evaluate((main) => !main.closest('[aria-hidden="true"], [inert]')),
    'main is hidden from screen readers'
  );
  // The wheel, because a script can scroll a page a reader cannot.
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.wheel(0, 200);
  await page
    .waitForFunction(() => scrollY > 0, undefined, { timeout: 3000 })
    .catch(() => assert.fail('the page does not scroll'));
}

const JOURNEYS = [
  { from: '/wiki', name: 'Changelog', to: '/changelog', title: 'Changelog' },
  { from: '/docs', name: 'OpenAPI', to: '/openapi', title: 'Harbour' },
  { from: '/showcase', name: 'Docs', to: '/docs', title: 'Overview' },
  { from: '/', name: 'Docs', to: '/docs', title: 'Overview' },
  // Keeps its layout, and with it the header that opened the menu.
  {
    from: '/docs',
    name: 'Terraform/OpenTofu',
    to: '/terraform',
    title: 'linear Provider'
  }
];

/** Changing the page closes both header panels, whatever changed it. */
async function checkNavigation(page: Page, origin: string) {
  const failures: string[] = [];
  const attempt = async (journey: string, run: () => Promise<void>) => {
    try {
      await run();
    } catch (error) {
      failures.push(`${journey}: ${(error as Error).message}`);
    }
  };

  for (const { from, name, to, title } of JOURNEYS)
    await attempt(`${from} → ${to}`, async () => {
      await visit(page, origin + from);
      await follow(page, name);
      await assertUsable(page, origin + to, title);
    });

  for (const [panel, open] of [
    ['menu', () => openTopLevel(page)],
    [
      'outline',
      async () => {
        await page.locator('[data-duxt-outline-trigger]').tap();
        await still(page.getByRole('dialog'));
      }
    ]
  ] as const)
    await attempt(`Back from /docs/images with the ${panel} open`, async () => {
      await visit(page, `${origin}/changelog`);
      await follow(page, 'Images');
      await assertUsable(page, `${origin}/docs/images`, 'Images');
      await open();
      await page.goBack();
      await assertUsable(page, `${origin}/changelog`, 'Changelog');
    });

  assert.deepEqual(failures, [], `At ${page.viewportSize()!.width}px`);
}

/**
 * The demo's Menu: every row has a leading icon and one label edge, in the
 * header's dropdown and in the mobile sheet, and each row still opens. On a
 * phone the page it opens is uncovered. A page in another version of a section
 * keeps the menus and the entry for that section marked.
 */
export async function checkDemoMenu(browser: Browser, origin: string) {
  const inContext = async (
    check: (page: Page, origin: string) => Promise<void>,
    width: number,
    hasTouch: boolean
  ) => {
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
  };
  await Promise.all([
    inContext(checkDropdown, 1440, false),
    inContext(checkSheet, 390, true),
    inContext(checkNavigation, 320, true).then(() =>
      inContext(checkNavigation, 412, true)
    )
  ]);
  console.log(
    'Demo Menu (#601): all ten rows share one icon and one label edge in five locales, in the dropdown and the mobile sheet; the sheet lists pages on /wiki and none on /showcase; Images and Diagrams open directly, and Nested menu opens and returns focus.'
  );
  console.log(
    'Demo Menu versions: /v2.x/openapi highlights the same five menus as /openapi and marks only OpenAPI, in the dropdown and the mobile sheet.'
  );
  console.log(
    'Demo header panels (#637): at 320 and 412 px the menu closes on five journeys, and the menu and the outline on browser Back; each new page scrolls and stays in the accessibility tree.'
  );
}
