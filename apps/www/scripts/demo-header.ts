import assert from 'node:assert/strict';
import type { Browser, Locator } from 'playwright-core';
import { hydrated, type Page } from './browser.ts';

// `title` is the layer's default, on a site that sets none of its own.
const LOCALES = [
  { root: '/', search: 'Search', title: 'Documentation' },
  { root: '/en-US', search: 'Search', title: 'Documentation' },
  { root: '/de-DE', search: 'Suchen', title: 'Dokumentation' },
  { root: '/es-ES', search: 'Buscar', title: 'Documentación' },
  { root: '/fr-FR', search: 'Rechercher', title: 'Documentation' },
  { root: '/pt-PT', search: 'Pesquisar', title: 'Documentação' },
  { root: '/pt-BR', search: 'Buscar', title: 'Documentação' }
];
const PHONES = [320, 360, 412];
const SETTLE_TIMEOUT = 10_000;

const under = (root: string, path: string) =>
  `${root === '/' ? '' : root}${path}`;

async function visit(page: Page, url: string) {
  const response = await page.goto(url);
  assert.equal(response?.status(), 200, url);
  await hydrated(page);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await settled(page, url);
}

/** Every measurement of a new width goes through here. */
async function resize(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await settled(page, `${page.url()} at ${width}px`);
}

/**
 * The header follows the notice's height a frame after a resize, and its
 * buttons slide to their new margins. Until both are done, two readings can
 * belong to two layouts.
 */
async function settled(page: Page, where: string) {
  const { width } = page.viewportSize()!;
  await page
    .waitForFunction(
      (width) => {
        const parts = ['header', '[data-duxt-sidebar-head]'].flatMap(
          (part) => document.querySelector(part) ?? []
        );
        const notice = document
          .querySelector('[role="status"]:has(> [data-duxt-announcement])')
          ?.getBoundingClientRect().bottom;
        const header = parts[0]?.getBoundingClientRect().top;
        const moving = parts.flatMap((part) =>
          part
            .getAnimations({ subtree: true })
            .filter((animation) => animation instanceof CSSTransition)
            .map((transition) => transition.transitionProperty)
        );
        const boxes = parts.flatMap((part) =>
          [part, ...part.querySelectorAll('a, button')].map((element) => {
            const { x, y, width, height } = element.getBoundingClientRect();
            return [x, y, width, height];
          })
        );
        const seen = window as { duxtLayout?: string };
        const last = seen.duxtLayout;
        seen.duxtLayout = JSON.stringify({
          window: innerWidth,
          notice,
          header,
          moving,
          boxes
        });
        return (
          innerWidth === width &&
          notice !== undefined &&
          header !== undefined &&
          Math.abs(header - notice) <= 1 &&
          !moving.length &&
          seen.duxtLayout === last
        );
      },
      width,
      { timeout: SETTLE_TIMEOUT }
    )
    .catch(async (error: Error) => {
      if (error.name !== 'TimeoutError') throw error;
      const layout = await page.evaluate(
        () => (window as { duxtLayout?: string }).duxtLayout
      );
      assert.fail(
        `${where}: the header has not settled under the notice within ${SETTLE_TIMEOUT} ms: ${layout}`
      );
    });
}

/** The four phone targets; `outline` only where the page has one. */
function phoneControls(page: Page, search: string) {
  const header = page.locator('header').first();
  const brand = header.locator('[data-duxt-header-brand]');
  return {
    menu: brand.locator('xpath=..').getByRole('button'),
    brand,
    // From 640px up its shortcut is part of the name.
    search: header.getByRole('button', {
      name: new RegExp(`^${search}(?:$|\\s)`)
    }),
    outline: header.locator('[data-duxt-outline-trigger]')
  };
}

/** The box a control takes, the box its text takes, and what a tap hits. */
function measure(control: Locator) {
  return control.evaluate((element) => {
    const box = ({ left, right, top, bottom }: DOMRect) => ({
      left,
      right,
      top,
      bottom
    });
    const range = document.createRange();
    range.selectNodeContents(element);
    const text = box(range.getBoundingClientRect());
    // The lines after a clamp still have boxes, though nothing draws them.
    const clamp = [...element.children].find(
      (child) => getComputedStyle(child).webkitLineClamp !== 'none'
    );
    if (clamp)
      text.bottom = Math.min(text.bottom, clamp.getBoundingClientRect().bottom);
    const bounds = element.getBoundingClientRect();
    const hit = document.elementFromPoint(
      bounds.left + bounds.width / 2,
      bounds.top + bounds.height / 2
    );
    return {
      box: box(bounds),
      text,
      hit: element.contains(hit)
    };
  });
}

/** Every control inside the header, its text inside it, and none on another. */
async function assertRow(
  page: Page,
  controls: Record<string, Locator>,
  where: string
) {
  // The header's own edge: `clientWidth` counts the scrollbar's gutter here.
  const header = await page.evaluate(() => {
    const { right, top, bottom } = document
      .querySelector('header')!
      .getBoundingClientRect();
    return { right, top, bottom, scroll: document.documentElement.scrollWidth };
  });
  assert.ok(header.scroll <= header.right, `${where}: scrolls sideways`);

  const measured = await Promise.all(
    Object.entries(controls).map(
      async ([name, control]) => [name, await measure(control)] as const
    )
  );
  for (const [index, [name, { box, text, hit }]] of measured.entries()) {
    const report = `${where}: ${name} ${JSON.stringify({ box, text })}`;
    assert.ok(
      box.left >= 0 &&
        box.right <= header.right &&
        box.top >= header.top &&
        box.bottom <= header.bottom,
      `${report} leaves the header ${JSON.stringify(header)}`
    );
    assert.ok(
      text.left >= box.left - 0.5 &&
        text.right <= box.right + 0.5 &&
        text.top >= box.top - 0.5 &&
        text.bottom <= box.bottom + 0.5,
      `${report}: its content leaves its box`
    );
    assert.ok(hit, `${report} is covered by something else`);
    for (const [other, { box: next }] of measured.slice(index + 1)) {
      assert.ok(
        box.right <= next.left ||
          next.right <= box.left ||
          box.bottom <= next.top ||
          next.bottom <= box.top,
        `${report} overlaps ${other} ${JSON.stringify(next)}`
      );
    }
  }
}

async function assertPhone(
  page: Page,
  origin: string,
  { root, search }: (typeof LOCALES)[number]
) {
  const docs = origin + under(root, '/docs');
  const controls = phoneControls(page, search);
  const dialog = page.getByRole('dialog');

  await page.setViewportSize({ width: PHONES[0]!, height: 800 });
  await visit(page, docs);
  await controls.outline.waitFor();
  for (const width of PHONES) {
    await resize(page, width, 800);
    await assertRow(page, controls, `${docs} at ${width}px`);
  }

  for (const width of [320, 412]) {
    await resize(page, width, 800);
    for (const input of ['pointer', 'keyboard'] as const) {
      const where = `${docs} at ${width}px by ${input}`;
      if (input === 'keyboard') {
        await controls.menu.focus();
        for (const name of ['brand', 'search', 'outline'] as const) {
          await page.keyboard.press('Tab');
          assert.ok(
            await controls[name].evaluate(
              (element) => element === document.activeElement
            ),
            `${where}: Tab reaches ${name}`
          );
        }
      }
      const activate = async (control: Locator) => {
        if (input === 'pointer') return control.click();
        await control.focus();
        await page.keyboard.press('Enter');
      };

      for (const [name, content] of [
        ['menu', dialog.locator('a[href]').first()],
        ['search', dialog.locator('input')],
        ['outline', dialog.locator('nav a[href*="#"]').first()]
      ] as const) {
        await activate(controls[name]);
        await content.waitFor();
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'detached' });
        await page.waitForFunction(
          (element) => element === document.activeElement,
          await controls[name].elementHandle(),
          { timeout: 5000 }
        );
      }

      await activate(controls.brand);
      await page.waitForURL(origin + root);
      await hydrated(page);
      // The landing page has no outline, and the other three keep their room.
      await controls.outline.waitFor({ state: 'hidden' });
      await settled(page, `${origin + root} at ${width}px`);
      const { menu, brand, search: trigger } = controls;
      await assertRow(
        page,
        { menu, brand, search: trigger },
        `${origin + root} at ${width}px`
      );
      await visit(page, docs);
    }
  }
}

/** Other sites' titles: they give way before any control leaves the row. */
async function assertTitles(
  page: Page,
  origin: string,
  { root, search, title }: (typeof LOCALES)[number]
) {
  const docs = origin + under(root, '/docs');
  await page.setViewportSize({ width: 320, height: 800 });
  await visit(page, docs);
  const controls = phoneControls(page, search);
  await controls.outline.waitFor();

  for (const [name, whole] of [
    [title, true],
    [`My ${title.toLowerCase()}`, true],
    // As many lines as the row is tall enough for.
    ['Centre de documentation Acme', true],
    // Wider than the row has room for, so it can only break.
    ['Donaudampfschifffahrt', false],
    // More than the row can hold, as words and as one word.
    ['Acme platform documentation '.repeat(8).trim(), false],
    ['Donaudampfschifffahrt'.repeat(8), false]
  ] as const) {
    await controls.brand.evaluate((element, text) => {
      const nodes = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      while (nodes.nextNode())
        if (nodes.currentNode.nodeValue?.trim()) {
          nodes.currentNode.nodeValue = text;
          return;
        }
      throw new Error('The brand draws no title');
    }, name);
    for (const width of [320, 360, 375, 384, 412, 640, 1023]) {
      await resize(page, width, 800);
      const where = `${docs} titled "${name}" at ${width}px`;
      await assertRow(page, controls, where);
      if (!whole) continue;
      const { lines, clipped } = await controls.brand.evaluate((element) => {
        const lines: number[] = [];
        const nodes = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        while (nodes.nextNode())
          for (const word of nodes.currentNode.nodeValue!.matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(nodes.currentNode, word.index);
            range.setEnd(nodes.currentNode, word.index + word[0].length);
            lines.push(range.getClientRects().length);
          }
        return {
          lines,
          clipped: [...element.children].some(
            (child) => child.scrollHeight > child.clientHeight + 1
          )
        };
      });
      assert.ok(
        lines.every((count) => count === 1),
        `${where}: a word of the title is broken`
      );
      assert.ok(!clipped, `${where}: the title is cut off`);
    }
  }
}

/** The brand and the sidebar's search start on one line at every width. */
async function assertDesktop(page: Page, url: string) {
  await page.setViewportSize({ width: 1024, height: 900 });
  await visit(page, url);
  const header = page.locator('header').first();
  const brand = header.locator('[data-duxt-header-brand]');
  const search = page.locator('[data-duxt-sidebar-head] button:has(kbd)');
  await search.waitFor();

  for (const width of [1024, 1279, 1280, 1279, 1024]) {
    await resize(page, width, 900);
    const where = `${url} at ${width}px`;
    const [brandBox, searchBox] = await Promise.all([
      measure(brand),
      measure(search)
    ]);
    assert.ok(
      searchBox.box.left >= 16 &&
        Math.abs(brandBox.box.left - searchBox.box.left) <= 1,
      `${where}: brand starts at ${brandBox.box.left}px, search at ${searchBox.box.left}px`
    );
    const row = await header
      .locator('a[href], button')
      .filter({ visible: true })
      .all();
    await assertRow(
      page,
      Object.fromEntries(
        row.map((control, index) => [`${index + 1}`, control])
      ),
      where
    );
  }
}

/** Without a sidebar the brand keeps the header's own padding. */
async function assertNoSidebar(page: Page, url: string) {
  await visit(page, url);
  for (const width of [1024, 1279, 1280]) {
    await resize(page, width, 900);
    const brand = page.locator('[data-duxt-header-brand]');
    const inset = await brand.evaluate((element) => {
      const row = element.closest('header')!.firstElementChild!;
      return (
        element.getBoundingClientRect().left -
        row.getBoundingClientRect().left -
        parseFloat(getComputedStyle(row).paddingInlineStart)
      );
    });
    assert.ok(
      Math.abs(inset) <= 1,
      `${url} at ${width}px: brand is ${inset}px off the header's padding`
    );
  }
}

/** One search at a time: the sidebar's from `lg` up, the header's below. */
async function assertSearchHandoff(page: Page, url: string) {
  await visit(page, url);
  const triggers = page
    .getByRole('button', { name: /^Search(?:$|\s)/ })
    .filter({ visible: true });
  const dialog = page.getByRole('dialog', { name: 'Search', exact: true });
  for (const [width, place] of [
    [1024, '[data-duxt-sidebar-head]'],
    [1023, 'header'],
    [320, 'header'],
    [1024, '[data-duxt-sidebar-head]']
  ] as const) {
    await resize(page, width, 900);
    const where = `${url} at ${width}px`;
    await page
      .locator(place)
      .getByRole('button', { name: /^Search(?:$|\s)/ })
      .filter({ visible: true })
      .waitFor();
    assert.equal(await triggers.count(), 1, `${where}: one search`);
    await triggers.click();
    await dialog.waitFor();
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  }
}

/** The demo's header at the widths where its row is tightest (#603). */
export async function checkDemoHeader(browser: Browser, origin: string) {
  const run = async (check: (page: Page) => Promise<void>) => {
    const context = await browser.newContext({ locale: 'en-GB' });
    try {
      await check(await context.newPage());
    } finally {
      await context.close();
    }
  };
  await Promise.all([
    ...LOCALES.map((locale) =>
      run((page) => assertPhone(page, origin, locale))
    ),
    ...LOCALES.map((locale) =>
      run((page) => assertTitles(page, origin, locale))
    ),
    ...['/wiki', '/docs', '/fr-FR/changelog'].map((path) =>
      run((page) => assertDesktop(page, origin + path))
    ),
    run((page) => assertNoSidebar(page, `${origin}/showcase`)),
    run((page) => assertSearchHandoff(page, `${origin}/wiki`))
  ]);
  console.log(
    'Demo header: brand and sidebar search share an edge from 1024px; menu, brand, search and outline fit and work from 320px in seven locales, with the default title too.'
  );
}
