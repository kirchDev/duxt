import assert from 'node:assert/strict';
import type { Browser, CDPSession, Page } from 'playwright-core';
import { hydrated } from './browser.ts';

/**
 * The media viewer, measured the way a reader meets it: on a desktop with a
 * mouse and a keyboard, and on a phone in both orientations with real touches.
 *
 * Images and diagrams open the same viewer, so `check:images` and
 * `check:interactive` run the same assertions over their own fixture.
 */
export interface ViewerFixture {
  url: string;
  /** The accessible name of the button that opens it. */
  trigger: string;
}

type Point = { x: number; y: number };

const DESKTOP = { width: 1440, height: 900 };
const PORTRAIT = { width: 412, height: 850 };
const LANDSCAPE = { width: 850, height: 412 };
const SETTLE_TIMEOUT = 10_000;

/** The demo's notice above the header: on screen, closed here, or never drawn. */
const NOTICES = ['visible', 'dismissed', 'absent'] as const;
const NOTICE = '[data-duxt-announcement]';

const triggerOf = (page: Page, fixture: ViewerFixture) =>
  page.getByRole('button', { name: fixture.trigger, exact: true }).first();

async function openPage(
  browser: Browser,
  fixture: ViewerFixture,
  viewport: { width: number; height: number },
  notice?: (typeof NOTICES)[number]
) {
  const touch = viewport !== DESKTOP;
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    isMobile: touch,
    reducedMotion: 'reduce'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  if (notice === 'absent')
    await page.addInitScript(() =>
      localStorage.setItem('duxt:announcements', '["demo-notice"]')
    );
  await page.goto(fixture.url, { timeout: 60_000 });
  await hydrated(page);
  await triggerOf(page, fixture).waitFor();
  if (notice === 'absent') assert.equal(await page.locator(NOTICE).count(), 0);
  else if (notice) await page.locator(NOTICE).waitFor();
  if (notice === 'dismissed') {
    // The demo hides this control, so no tap reaches it.
    await page.locator(`${NOTICE} button`).dispatchEvent('click');
    await page.locator(NOTICE).waitFor({ state: 'detached' });
  }
  return page;
}

/** Two frames, so a resize observer and the render it causes have both run. */
const settled = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
  );

/**
 * Turn the phone and wait until the page behind the viewer is laid out for it:
 * the header follows the notice's new height a frame late, and the control may
 * still be on its way to its new size.
 */
async function turn(
  page: Page,
  fixture: ViewerFixture,
  viewport: typeof PORTRAIT
) {
  await page.setViewportSize(viewport);
  // By selector: the open viewer hides the page from the accessibility tree.
  const control = `button[aria-label="${fixture.trigger}"]`;
  await page.waitForFunction(
    ({ width, control, NOTICE }) => {
      const box = (element?: Element | null) => {
        const { top, bottom, width, height } =
          element?.getBoundingClientRect() ?? new DOMRect();
        return { top, bottom, width, height };
      };
      const notice = box(document.querySelector(NOTICE)?.parentElement);
      const header = box(document.querySelector('header'));
      const seen = window as { duxtLayout?: string };
      const last = seen.duxtLayout;
      seen.duxtLayout = JSON.stringify([
        innerWidth,
        notice,
        header,
        box(document.querySelector(control))
      ]);
      return (
        innerWidth === width &&
        Math.abs(header.top - notice.bottom) <= 1 &&
        seen.duxtLayout === last
      );
    },
    { width: viewport.width, control, NOTICE },
    { timeout: SETTLE_TIMEOUT }
  );
  await settled(page);
}

/**
 * Leave the control cut by the bottom edge of a scrolled page and open it
 * there. A focus return that scrolls has to move the page to show all of it.
 */
async function openCut(page: Page, fixture: ViewerFixture) {
  const trigger = triggerOf(page, fixture);
  await trigger.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  const point = await trigger.evaluate((button) => {
    // Room for a control near the top of the page to be cut as well.
    document.body.style.paddingTop = `${innerHeight}px`;
    const box = button.getBoundingClientRect();
    const shown = Math.min(box.height / 2, innerHeight / 3);
    scrollTo({
      top: scrollY + box.top + shown - innerHeight,
      behavior: 'instant'
    });
    return { x: box.left + box.width / 2, y: innerHeight - shown / 2 };
  });
  const { scrollY, top } = await trigger.evaluate((button) => ({
    scrollY: window.scrollY,
    top: button.getBoundingClientRect().top
  }));
  assert.ok(scrollY > 0, 'The viewer must be opened from a scrolled page');

  if (await page.evaluate(() => navigator.maxTouchPoints > 0))
    await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);

  await opening(page);
  return { trigger, scrollY, top };
}

/** Until the viewer has arrived and shows its media. */
async function opening(page: Page) {
  await page.getByRole('dialog').waitFor();
  // The dialog scales in, so it covers the viewport only at the animation's end.
  await page.getByRole('dialog').evaluate(async (dialog) => {
    await Promise.all(dialog.getAnimations().map(({ finished }) => finished));
  });
  await loaded(page);
  await settled(page);
}

/**
 * Until the visible media has its file. An image that is zoomed, or reset on a
 * turned phone, asks for another one. The browser draws the last one meanwhile,
 * in the right box, but reports no intrinsic size.
 */
const loaded = (page: Page) =>
  page.waitForFunction(() =>
    [...document.querySelectorAll('[data-viewer-image]')].some(
      (media) =>
        media.getClientRects().length > 0 &&
        (!(media instanceof HTMLImageElement) ||
          (media.complete && media.naturalWidth > 0))
    )
  );

/** Everything drawn, in viewport coordinates. */
async function measure(page: Page) {
  await loaded(page);
  return page.getByRole('dialog').evaluate((dialog) => {
    const rect = (element: Element) => {
      const { left, top, right, bottom, width, height } =
        element.getBoundingClientRect();
      return { left, top, right, bottom, width, height };
    };
    const media = [...dialog.querySelectorAll('[data-viewer-image]')].find(
      (element) => element.getClientRects().length > 0
    )!;
    const drawing = media.querySelector('svg')?.viewBox.baseVal;
    const ratio =
      media instanceof HTMLImageElement
        ? media.naturalWidth / media.naturalHeight
        : drawing!.width / drawing!.height;
    const title = document.getElementById(
      dialog.getAttribute('aria-labelledby')!
    )!;
    const { transform } = getComputedStyle(media);
    const matrix = new DOMMatrixReadOnly(transform);
    return {
      viewport: { width: innerWidth, height: innerHeight },
      pageScale: visualViewport!.scale,
      scrollY: window.scrollY,
      dialog: rect(dialog),
      drawer: document.querySelectorAll(
        '[data-vaul-drawer], [data-slot="drawer-handle"]'
      ).length,
      controls: [...dialog.querySelectorAll('button, a')].map(rect),
      caption: title.classList.contains('sr-only') ? undefined : rect(title),
      stage: rect(media.parentElement!),
      media: rect(media),
      picture: rect(media.querySelector('svg') ?? media),
      ratio,
      scale: matrix.a,
      offset: { x: matrix.e, y: matrix.f }
    };
  });
}

type Layout = Awaited<ReturnType<typeof measure>>;

/** Fitted at 100%, centred in the room between the controls and the caption. */
function assertFitted(layout: Layout, where: string) {
  const { viewport, dialog, stage, media, picture, caption, controls } = layout;
  const report = `${where}: ${JSON.stringify(layout)}`;

  assert.equal(
    layout.drawer,
    0,
    `The viewer must not be a drawer at ${report}`
  );
  assert.ok(
    dialog.left <= 0 &&
      dialog.top <= 0 &&
      dialog.right >= viewport.width - 1 &&
      dialog.bottom >= viewport.height - 1,
    `The viewer must cover the viewport at ${report}`
  );
  assert.equal(layout.scale, 1, `The viewer must open at 100% at ${report}`);
  assert.ok(
    media.left >= stage.left - 1 &&
      media.right <= stage.right + 1 &&
      media.top >= stage.top - 1 &&
      media.bottom <= stage.bottom + 1,
    `The media must fit its stage at ${report}`
  );
  assert.ok(
    Math.abs(media.left + media.right - viewport.width) <= 2 &&
      Math.abs(media.top + media.bottom - stage.top - stage.bottom) <= 2,
    `The media must be centred at ${report}`
  );
  assert.ok(
    Math.abs(picture.width / picture.height / layout.ratio - 1) < 0.02,
    `The media must keep its aspect ratio at ${report}`
  );
  assert.ok(
    controls.length >= 4 &&
      controls.every(
        (control) =>
          control.left >= 0 &&
          control.right <= viewport.width &&
          control.top >= 0 &&
          control.bottom <= stage.top
      ),
    `Every control must be on screen above the media at ${report}`
  );
  assert.ok(
    !caption ||
      (caption.top >= stage.bottom && caption.bottom <= viewport.height),
    `The caption must be on screen below the media at ${report}`
  );
}

/** Zoomed media may be larger than its stage, but no gap opens at its edges. */
function assertInReach({ stage, media }: Layout, where: string) {
  for (const [start, end] of [
    ['left', 'right'],
    ['top', 'bottom']
  ] as const) {
    const larger = media[end] - media[start] > stage[end] - stage[start];
    assert.ok(
      larger
        ? media[start] <= stage[start] + 1 && media[end] >= stage[end] - 1
        : media[start] >= stage[start] - 1 && media[end] <= stage[end] + 1,
      `The media must stay in reach ${where}: ${JSON.stringify({ stage, media })}`
    );
  }
}

/** Touches as the browser receives them, `from` to `to`, one entry per finger. */
async function swipe(
  cdp: CDPSession,
  from: Point[],
  to: Point[],
  { lift = true } = {}
) {
  const at = (step: number) =>
    from.map((start, id) => ({
      id,
      x: start.x + (to[id]!.x - start.x) * step,
      y: start.y + (to[id]!.y - start.y) * step
    }));
  // One finger lands after the other, as a hand's do.
  for (let fingers = 1; fingers <= from.length; fingers++)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: at(0).slice(0, fingers)
    });
  for (const step of [0.25, 0.5, 0.75, 1])
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: at(step)
    });
  if (lift)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: []
    });
}

const around = ({ x, y }: Point, distance: number): Point[] => [
  { x: x - distance / 2, y },
  { x: x + distance / 2, y }
];

const centre = ({ stage }: Layout): Point => ({
  x: (stage.left + stage.right) / 2,
  y: (stage.top + stage.bottom) / 2
});

/** Close, and find the page where it was left with focus on the control. */
async function assertReturned(
  page: Page,
  { trigger, scrollY }: Awaited<ReturnType<typeof openCut>>,
  where: string
) {
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await settled(page);
  const left = await trigger.evaluate((button) => ({
    focused: document.activeElement === button,
    scrollY: window.scrollY,
    overflow: getComputedStyle(document.body).overflow
  }));
  assert.ok(left.focused, `Closing must return focus to the control ${where}`);
  assert.ok(
    Math.abs(left.scrollY - scrollY) <= 1,
    `Closing must leave the page at ${scrollY}px ${where}, not ${left.scrollY}px`
  );
  assert.notEqual(
    left.overflow,
    'hidden',
    `Closing must release the page's scroll ${where}`
  );
}

async function checkDesktop(browser: Browser, fixture: ViewerFixture) {
  const page = await openPage(browser, fixture, DESKTOP);
  try {
    const opened = await openCut(page, fixture);
    const layout = await measure(page);
    assertFitted(layout, 'desktop');

    await page.keyboard.press('+');
    await page.keyboard.press('+');
    await settled(page);
    assert.equal(
      (await measure(page)).scale,
      2,
      'The + key must step the zoom'
    );

    // Released outside the stage before the drag was captured.
    const edge = { x: centre(layout).x, y: layout.stage.top + 1 };
    await page.mouse.move(edge.x, edge.y);
    await page.mouse.down();
    await page.mouse.move(edge.x, edge.y - 3);
    await page.mouse.up();
    const before = await measure(page);
    await page.mouse.move(edge.x, edge.y + 60, { steps: 4 });
    await settled(page);
    assert.deepEqual(
      (await measure(page)).offset,
      before.offset,
      'A mouse with no button held must not pan the media'
    );

    await page.keyboard.press('0');
    await settled(page);
    assertFitted(await measure(page), 'desktop, reset from the keyboard');
    await page.mouse.move(centre(layout).x, centre(layout).y);
    await page.mouse.wheel(0, -300);
    await settled(page);
    assert.ok(
      (await measure(page)).scale > 1.2,
      'The wheel must zoom the media'
    );

    await page.keyboard.press('Escape');
    await assertReturned(page, opened, 'on desktop');
  } finally {
    await page.context().close();
  }
}

async function checkPhone(
  browser: Browser,
  fixture: ViewerFixture,
  viewport: typeof PORTRAIT
) {
  const portrait = viewport === PORTRAIT;
  const where = `in ${portrait ? 'portrait' : 'landscape'}`;
  const page = await openPage(browser, fixture, viewport);
  const cdp = await page.context().newCDPSession(page);
  const dialog = page.getByRole('dialog');

  try {
    // WebKit does not focus a button it activates by tap or click.
    await triggerOf(page, fixture).evaluate((button) =>
      button.addEventListener('mousedown', (event) => event.preventDefault())
    );
    let opened = await openCut(page, fixture);
    const fitted = await measure(page);
    assertFitted(fitted, where);
    const middle = centre(fitted);

    await page.touchscreen.tap(middle.x, middle.y);
    await settled(page);
    assert.equal((await measure(page)).scale, 2, `A tap must zoom ${where}`);
    await page.touchscreen.tap(middle.x, middle.y);
    await settled(page);
    assert.equal((await measure(page)).scale, 1, `A tap must reset ${where}`);

    await swipe(cdp, around(middle, 60), around(middle, 180));
    await settled(page);
    const pinched = await measure(page);
    assert.ok(
      Math.abs(pinched.scale - 3) < 0.1,
      `Spreading two fingers threefold must zoom to 300% ${where}, not ${pinched.scale}`
    );
    assertInReach(pinched, `after a pinch ${where}`);

    await swipe(cdp, [middle], [{ x: middle.x + 60, y: middle.y }]);
    await settled(page);
    const panned = await measure(page);
    assert.ok(
      panned.offset.x - pinched.offset.x > 40,
      `One finger must pan the zoomed media ${where}: ${JSON.stringify({ from: pinched.offset, to: panned.offset })}`
    );
    // Far past the media's own edge, in several strokes.
    for (let stroke = 0; stroke < 6; stroke++)
      await swipe(
        cdp,
        [{ x: 40, y: fitted.stage.top + 10 }],
        [{ x: viewport.width - 10, y: fitted.stage.bottom - 10 }]
      );
    await settled(page);
    assertInReach(await measure(page), `after panning past its edge ${where}`);

    // On the controls' row, where no handler of the stage takes the touch.
    const bar = { x: viewport.width / 4, y: 30 };
    await swipe(cdp, [bar], [{ x: bar.x, y: viewport.height - 20 }]);
    await swipe(cdp, around(bar, 40), around(bar, 160));
    await settled(page);
    const still = await measure(page);
    assert.equal(
      still.scrollY,
      opened.scrollY,
      `Touches in the viewer must not scroll the page ${where}`
    );
    assert.equal(
      still.pageScale,
      1,
      `Touches in the viewer must not zoom the page ${where}`
    );

    const turned = portrait ? LANDSCAPE : PORTRAIT;
    await turn(page, fixture, turned);
    const rotated = await measure(page);
    assert.ok(
      Math.abs(rotated.scale - still.scale) < 0.001,
      `Rotating must keep the zoom level ${where}`
    );
    assertInReach(rotated, `after rotating ${where}`);
    await dialog.getByRole('button', { name: 'Reset zoom' }).tap();
    await settled(page);
    assertFitted(await measure(page), `${where}, rotated and reset`);

    await turn(page, fixture, viewport);
    await dialog.getByRole('button', { name: 'Close image viewer' }).tap();
    await assertReturned(page, opened, `after rotating and back ${where}`);

    // The viewer goes away under a finger that is still down.
    await openCut(page, fixture);
    await swipe(cdp, [middle], [{ x: middle.x + 20, y: middle.y }], {
      lift: false
    });
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: []
    });
    opened = await openCut(page, fixture);
    await swipe(cdp, [middle], [{ x: middle.x + 60, y: middle.y }]);
    await settled(page);
    assertFitted(await measure(page), `${where}, reopened after a lost touch`);

    // Closed the other way round: the page is laid out anew behind the viewer,
    // and the control still stands where it did, or on screen where that place
    // is gone.
    await turn(page, fixture, turned);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await settled(page);
    const shown = await opened.trigger.evaluate((button) => {
      const { top, bottom } = button.getBoundingClientRect();
      return { focused: document.activeElement === button, top, bottom };
    });
    assert.ok(
      shown.focused &&
        (opened.top < turned.height
          ? Math.abs(shown.top - opened.top) <= 1
          : shown.bottom > 0 && shown.top < turned.height),
      `Closing after rotating must return to the control ${where}: ${JSON.stringify({ from: opened.top, ...shown })}`
    );
  } finally {
    await page.context().close();
  }
}

/**
 * Opened while the pinned notice and header cut the control at the top.
 *
 * The control is less tall in portrait, so one whose lower edge a reader taps in
 * landscape can end up behind the bars once the phone is turned.
 */
async function checkUnderBars(
  browser: Browser,
  fixture: ViewerFixture,
  notice: (typeof NOTICES)[number]
) {
  const page = await openPage(browser, fixture, PORTRAIT, notice);
  const trigger = triggerOf(page, fixture);
  const dialog = page.getByRole('dialog');
  const measured = () =>
    trigger.evaluate((button) => {
      const { left, top, width, height, bottom } =
        button.getBoundingClientRect();
      const bars = document.querySelector('header')!.getBoundingClientRect();
      const hit = document.elementFromPoint(left + width / 2, top + height / 2);
      return {
        focused: document.activeElement === button,
        reachable: button.contains(hit),
        x: left + width / 2,
        top,
        bottom,
        height,
        bars: bars.bottom,
        scrollY: window.scrollY,
        room: innerHeight
      };
    });

  /** Put the control's top at `top` and tap the middle of what shows of it. */
  const openAt = async (top: number, where: string) => {
    await trigger.evaluate(
      (button, top) =>
        scrollBy({
          top: button.getBoundingClientRect().top - top,
          behavior: 'instant'
        }),
      top
    );
    await settled(page);
    const placed = await measured();
    assert.ok(
      Math.abs(placed.top - top) <= 1 &&
        placed.top < placed.bars &&
        placed.bottom > placed.bars,
      `The bars must cut the control ${where}: ${JSON.stringify(placed)}`
    );
    await page.touchscreen.tap(
      placed.x,
      (placed.bars + Math.min(placed.bottom, placed.room)) / 2
    );
    await opening(page);
    return placed;
  };
  const close = async () => {
    await dialog.getByRole('button', { name: 'Close image viewer' }).tap();
    await dialog.waitFor({ state: 'detached' });
    await settled(page);
    return measured();
  };

  try {
    await page.evaluate(() => document.fonts.ready);
    await trigger.scrollIntoViewIfNeeded();
    await turn(page, fixture, PORTRAIT);
    const portrait = await measured();
    await turn(page, fixture, LANDSCAPE);
    const landscape = await measured();

    // A sliver, left alone when nothing turned.
    let where = `with the notice ${notice}, closed without turning`;
    let from = await openAt(landscape.bars + 2 - landscape.height, where);
    let to = await close();
    assert.ok(
      to.focused && Math.abs(to.scrollY - from.scrollY) <= 1,
      `Closing must leave the page where it was ${where}: ${JSON.stringify({ from, to })}`
    );

    for (const [below, state] of [
      [-10, 'behind the bars'],
      [40, 'still in view']
    ] as const) {
      where = `with the notice ${notice}, turned until the control is ${state}`;
      from = await openAt(portrait.bars + below - portrait.height, where);
      await turn(page, fixture, PORTRAIT);
      to = await close();
      const report = `${where}: ${JSON.stringify({ from, to })}`;
      assert.ok(to.focused, `Closing must return focus ${report}`);
      if (below < 0)
        assert.ok(
          to.reachable && to.top >= to.bars && to.bottom <= to.room,
          `Closing must bring the control into view ${report}`
        );
      else
        assert.ok(
          Math.abs(to.top - from.top) <= 1,
          `Closing must leave the control where it stood ${report}`
        );
      await turn(page, fixture, LANDSCAPE);
    }
  } finally {
    await page.context().close();
  }
}

export async function checkMediaViewer(
  browser: Browser,
  fixture: ViewerFixture
) {
  await Promise.all([
    checkDesktop(browser, fixture),
    checkPhone(browser, fixture, PORTRAIT),
    checkPhone(browser, fixture, LANDSCAPE),
    ...NOTICES.map((notice) => checkUnderBars(browser, fixture, notice))
  ]);
}
