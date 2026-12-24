import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright-core';
import { hydrated } from './browser.ts';

const NOTICE = '[role="status"]:has(> [data-duxt-announcement="demo-notice"])';

const LONG =
  'A notice this long wraps on every window the sidebar is drawn in. '.repeat(
    12
  );

/** Every pinned box of the page, in viewport pixels. */
function measure(page: Page) {
  return page.evaluate((selector) => {
    const box = (element: Element | null | undefined) => {
      if (!element?.checkVisibility()) return;
      const { top, bottom } = element.getBoundingClientRect();
      return { top, bottom };
    };
    const find = (target: string) => box(document.querySelector(target));
    return {
      notice: find(selector),
      header: find('header'),
      sidebar: find('[data-duxt-sidebar]'),
      head: find('[data-duxt-sidebar-head]'),
      foot: find('[data-duxt-sidebar-foot]'),
      progress: find('[data-duxt-progress]'),
      scroll: scrollY,
      height: innerHeight
    };
  }, NOTICE);
}

type Boxes = Awaited<ReturnType<typeof measure>>;

/** Two frames: one for the browser to report a new size, one to draw it. */
function drawn(page: Page) {
  return page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      )
  );
}

function near(actual: number, expected: number, message: string) {
  assert.ok(
    Math.abs(actual - expected) <= 1,
    `${message}: ${actual} instead of ${expected}`
  );
}

/** The bounds that hold wherever the reader is on the page. */
function assertPinned(boxes: Boxes, where: string, notice = true) {
  const { header, sidebar, head, foot, progress, height } = boxes;
  assert.ok(header, `${where}: the header is drawn`);
  if (notice) {
    assert.ok(boxes.notice, `${where}: the notice is drawn`);
    near(boxes.notice.top, 0, `${where}: the notice starts the page`);
    near(
      header.top,
      boxes.notice.bottom,
      `${where}: the header starts at the bottom of the notice`
    );
  } else {
    assert.equal(boxes.notice, undefined, `${where}: no notice is drawn`);
    near(header.top, 0, `${where}: the header starts the page`);
  }
  // A notice taller than the window leaves no room to hold bounds in.
  if (sidebar && header.bottom < height) {
    assert.ok(head && foot, `${where}: the sidebar has a head and a foot`);
    assert.ok(
      head.top >= header.bottom && head.top <= header.bottom + 24,
      `${where}: the sidebar starts below the header: ${JSON.stringify(boxes)}`
    );
    assert.ok(
      foot.bottom <= height + 0.5 && foot.bottom >= height - 48,
      `${where}: the sidebar ends with the window: ${JSON.stringify(boxes)}`
    );
  }
  if (progress)
    near(
      progress.top,
      header.bottom,
      `${where}: the progress line runs under the header`
    );
}

async function scrollTo(page: Page, share: number) {
  await page.evaluate((to) => {
    const { scrollHeight, clientHeight } = document.documentElement;
    window.scrollTo({
      top: (scrollHeight - clientHeight) * to,
      behavior: 'instant'
    });
  }, share);
  await drawn(page);
}

async function assertThroughout(page: Page, where: string, notice = true) {
  for (const [name, share] of [
    ['top', 0],
    ['middle', 0.5],
    ['end', 1]
  ] as const) {
    await scrollTo(page, share);
    assertPinned(await measure(page), `${where}, ${name} of the page`, notice);
  }
}

/** Open a page of the demo with its notice on screen. */
async function open(page: Page, url: string) {
  await page.goto(url);
  await hydrated(page);
  await page.locator(NOTICE).waitFor();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await drawn(page);
}

async function writeNotice(page: Page, text: string) {
  await page
    .locator(`${NOTICE} p > span`)
    .evaluate((element, next) => (element.textContent = next), text);
  await drawn(page);
}

/** The room a jump leaves above its target, and where the target is. */
function landing(page: Page, id: string) {
  return page.evaluate((hash) => {
    const target = document.getElementById(hash)!;
    const px = (value: string) => Number.parseFloat(value) || 0;
    return {
      top: target.getBoundingClientRect().top,
      margin: px(getComputedStyle(target).scrollMarginTop),
      padding: px(getComputedStyle(document.documentElement).scrollPaddingTop)
    };
  }, id);
}

/** A heading below the whole stack, with the notice counted exactly once. */
async function assertLanded(page: Page, id: string, where: string) {
  const boxes = await measure(page);
  const { top, margin } = await landing(page, id);
  assertPinned(boxes, where);
  assert.ok(boxes.scroll > 0, `${where}: the page scrolled to its heading`);
  assert.ok(
    top >= boxes.header!.bottom,
    `${where}: the heading clears the header: ${top}, ${JSON.stringify(boxes)}`
  );
  near(
    top,
    boxes.notice!.bottom + margin,
    `${where}: the jump counts the notice once`
  );
}

const LONG_PAGE = '/docs/synced-tabs';
const HEADING = 'direct-and-nested-tabs-together';

async function checkLayouts(page: Page, origin: string, paths: string[]) {
  for (const path of paths) {
    await open(page, origin + path);
    await assertThroughout(page, path);
  }
}

/** Between layouts, without a new document. */
async function checkSwitching(page: Page, origin: string) {
  await open(page, `${origin}/docs`);
  for (const path of ['/changelog', '/wiki', '/', '/docs/comparison']) {
    await page.evaluate((to) => {
      const root = document.querySelector('#__nuxt') as Element & {
        __vue_app__: {
          config: {
            globalProperties: {
              $router: { push(to: string): Promise<unknown> };
            };
          };
        };
      };
      return root.__vue_app__.config.globalProperties.$router
        .push(to)
        .then(() => undefined);
    }, path);
    await page.waitForURL(origin + path);
    await page.locator('main h1').first().waitFor();
    await page.locator(NOTICE).waitFor();
    await drawn(page);
    await assertThroughout(page, `${path} after a client navigation`);
  }

  // The table's own pinned head follows too.
  await page.setViewportSize({ width: 1440, height: 420 });
  await drawn(page);
  const pinned = await page.evaluate(() => {
    const bar = document.querySelector('[data-duxt-comparison-bar]');
    const group = bar?.closest('[data-duxt-comparison-group]');
    if (!bar || !group) return;
    const { top } = group.getBoundingClientRect();
    window.scrollTo({ top: top + scrollY - 40, behavior: 'instant' });
    return {
      bar: bar.getBoundingClientRect().top,
      group: group.getBoundingClientRect().top,
      header: document.querySelector('header')!.getBoundingClientRect().bottom
    };
  });
  assert.ok(pinned, 'The demo compares products in a table');
  assert.ok(pinned.group < pinned.header, 'The table reaches under the header');
  near(pinned.bar, pinned.header, 'The comparison head is pinned');
}

/** A taller notice, and a window that changes under it. */
async function checkHeights(page: Page, origin: string) {
  await page.setViewportSize({ width: 1440, height: 700 });
  await open(page, `${origin}/docs/nesting/harbour/arrival`);
  const single = (await measure(page)).notice!.bottom;
  await writeNotice(page, LONG);
  const wrapped = (await measure(page)).notice!.bottom;
  assert.ok(wrapped > single + 10, 'The long notice wraps');
  await assertThroughout(page, 'A wrapped notice');
  await page.setViewportSize({ width: 1100, height: 620 });
  await drawn(page);
  assert.ok(
    (await measure(page)).notice!.bottom > wrapped + 10,
    'The notice wraps further in a narrower window'
  );
  await assertThroughout(page, 'A wrapped notice after a resize');

  const before = await measure(page);
  const scrolled = await page
    .locator('[data-duxt-sidebar-tree]')
    .evaluate((tree) => {
      tree.scrollTop = tree.scrollHeight;
      return tree.scrollTop;
    });
  assert.ok(scrolled > 0, 'The long tree scrolls');
  const after = await measure(page);
  assert.deepEqual(
    [after.head, after.foot],
    [before.head, before.foot],
    'The head and the foot of the sidebar stay while its tree scrolls'
  );

  await scrollTo(page, 0);
  await writeNotice(page, LONG.repeat(12));
  const tall = await measure(page);
  assert.ok(tall.notice!.bottom > tall.height, 'The notice is not capped');
  await assertThroughout(page, 'A notice taller than the window');
  const end = await measure(page);
  assert.ok(end.scroll > 0, 'The page scrolls under the tall notice');
  near(
    end.notice!.bottom,
    tall.notice!.bottom,
    'The tall notice keeps its height at the end of the page'
  );
}

/** Runs in the page: reading the strip's box throws until `failing` is unset. */
function failReadings(selector: string) {
  const read = Element.prototype.getBoundingClientRect;
  const readings = { failing: true, failed: 0 };
  Object.assign(window, { readings });
  Element.prototype.getBoundingClientRect = function () {
    if (readings.failing && this.matches(selector)) {
      readings.failed++;
      throw new Error('The notice cannot be measured');
    }
    return read.call(this);
  };
}

/** Let the check itself read the strip again, and say how often it failed. */
function allowReadings(page: Page) {
  return page.evaluate(() => {
    const { readings } = window as unknown as {
      readings: { failing: boolean; failed: number };
    };
    readings.failing = false;
    return readings.failed;
  });
}

/** Closed from the page, because the demo hides the button from its readers. */
async function closeNotice(page: Page, where: string) {
  await page
    .locator(`${NOTICE} button`)
    .evaluate((button: HTMLButtonElement) => button.click());
  await page.locator(NOTICE).waitFor({ state: 'detached' });
  await drawn(page);
  await assertThroughout(page, `${where}, the notice closed`, false);
}

/** The strip cannot be read while the page hydrates. */
async function checkFailedReading(page: Page, origin: string) {
  const where = 'After a failed first reading';
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.addInitScript(failReadings, NOTICE);
  await open(page, `${origin}/docs/nesting/harbour/arrival`);
  assert.ok((await allowReadings(page)) > 0, `${where}: a reading failed`);
  assert.equal(
    await page.locator('main h1').first().innerText(),
    'Arrival',
    `${where}: the page stays`
  );
  await assertThroughout(page, where);
  await closeNotice(page, where);
}

/** The strip cannot be read while a narrower window wraps it. */
async function checkFailedResize(page: Page, origin: string) {
  const where = 'Resized while the notice cannot be read';
  await page.setViewportSize({ width: 1100, height: 620 });
  await open(page, `${origin}/docs/nesting/harbour/arrival`);
  const single = (await measure(page)).notice!.bottom;
  await page.evaluate(() => window.scrollTo({ top: 90, behavior: 'instant' }));
  await page.evaluate(failReadings, NOTICE);
  await page.setViewportSize({ width: 330, height: 700 });
  await drawn(page);

  // Before anything can change the size again.
  const covered = await page
    .locator(`${NOTICE} a`)
    .evaluate((link) =>
      [...link.getClientRects()].flatMap(({ left, right, top, bottom }) =>
        [left + 1, (left + right) / 2, right - 1].flatMap((x) =>
          [top + 1, (top + bottom) / 2, bottom - 1]
            .filter((y) => !link.contains(document.elementFromPoint(x, y)))
            .map((y) => ({ x, y }))
        )
      )
    );
  assert.deepEqual(covered, [], `${where}: nothing covers its link`);

  await allowReadings(page);
  const boxes = await measure(page);
  assert.ok(boxes.scroll > 0, `${where}: the page is scrolled`);
  assert.ok(boxes.notice!.bottom > single + 10, `${where}: the notice wraps`);
  assertPinned(boxes, where);
  await closeNotice(page, where);
}

async function checkJumps(page: Page, origin: string) {
  await page.setViewportSize({ width: 1440, height: 700 });
  await open(page, origin + LONG_PAGE);
  await writeNotice(page, LONG);

  await scrollTo(page, 0.5);
  await page.evaluate(() =>
    document.querySelector<HTMLElement>('a[href="#duxt-main"]')!.click()
  );
  await drawn(page);
  const { header } = await measure(page);
  const main = await landing(page, 'duxt-main');
  assert.ok(
    main.top >= header!.bottom - 1,
    `The skip link lands below the header: ${main.top}`
  );

  const link = page.locator(
    `main a:not(.duxt-heading-link)[href="#${HEADING}"]`
  );
  await link.first().click();
  await page.waitForFunction((id) => location.hash === `#${id}`, HEADING);
  await drawn(page);
  await assertLanded(page, HEADING, 'A jump');
  assert.match(
    (await link.first().getAttribute('class')) ?? '',
    /(?:^| )border-primary(?: |$)/,
    'The heading jumped to is the active one'
  );

  // Placed right is not enough: nothing may be painted over the line.
  assert.ok(
    await page.evaluate(() => {
      const line = document.querySelector<HTMLElement>('[data-duxt-progress]')!;
      line.style.pointerEvents = 'auto';
      const { top } = line.getBoundingClientRect();
      return line.contains(document.elementFromPoint(1, top + 1));
    }),
    'Nothing covers the progress line'
  );

  await open(page, `${origin}/openapi/demo/echoconsignment`);
  const id = await page.locator('[id$="-try-it"]').first().getAttribute('id');
  const client = await landing(page, id!);
  near(client.margin, 60, 'The request panel leaves room for the header');
  near(
    client.padding,
    (await measure(page)).notice!.bottom,
    'The document leaves room for the notice'
  );
}

/** Opened at a heading, before the browser has drawn the notice. */
async function checkOpenedAtHeading(page: Page, origin: string) {
  for (const width of [1440, 900, 330]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('about:blank');
    await open(page, `${origin}${LONG_PAGE}#${HEADING}`);
    await page
      .waitForFunction(
        ({ id, notice }) => {
          const target = document.getElementById(id)!;
          const strip = document.querySelector(notice)!;
          return (
            Math.abs(
              target.getBoundingClientRect().top -
                strip.getBoundingClientRect().bottom -
                Number.parseFloat(getComputedStyle(target).scrollMarginTop)
            ) <= 1
          );
        },
        { id: HEADING, notice: NOTICE },
        { timeout: 5000 }
      )
      .catch(() => undefined);
    await assertLanded(page, HEADING, `Opened at a heading at ${width}px`);
  }
}

/** Closed, the notice leaves no gap, on this page and on the next. */
async function checkClosed(page: Page, origin: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, `${origin}/docs`);
  await closeNotice(page, 'On the docs');
  await page.goto(`${origin}/docs`);
  await hydrated(page);
  await assertThroughout(page, 'A page without a notice', false);
}

/**
 * The notice above the header stays pinned, and everything pinned below it
 * follows its height.
 */
export async function checkPinnedNotice(browser: Browser, origin: string) {
  const parts: ((page: Page) => Promise<void>)[] = [
    (page) =>
      checkLayouts(page, origin, ['/docs', '/changelog', '/bruno', '/wiki']),
    (page) =>
      checkLayouts(page, origin, ['/openapi/demo/echoconsignment', '/']),
    (page) => checkSwitching(page, origin),
    (page) => checkHeights(page, origin),
    (page) => checkFailedReading(page, origin),
    (page) => checkFailedResize(page, origin),
    (page) => checkJumps(page, origin),
    (page) => checkOpenedAtHeading(page, origin),
    (page) => checkClosed(page, origin)
  ];
  await Promise.all(
    parts.map(async (part) => {
      const page = await browser.newPage({
        viewport: { width: 2560, height: 1270 },
        locale: 'en-GB',
        // A jump arrives at once instead of scrolling there.
        reducedMotion: 'reduce'
      });
      try {
        await part(page);
      } finally {
        await page.close();
      }
    })
  );
  console.log(
    'Pinned notice: the header, columns and jumps follow its height.'
  );
}
