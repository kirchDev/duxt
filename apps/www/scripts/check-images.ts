#!/usr/bin/env node
import { checkWikiFixtures, WIKI_ROUTES } from './wiki-fixture.ts';
import { checkInfoboxFixtures, checkInfoboxImage } from './infobox-fixture.ts';

/**
 * Reads the images off a BUILT page and fails the build over what `ProseImg`
 * promises.
 *
 * WHY THIS EXISTS AT ALL. Every `![…]` in the component reference sits inside a
 * fenced code block, so for as long as this repository has had a `ProseImg` the
 * build has never rendered one — and a component nothing renders is a component
 * nothing checks. The zoom had been broken since the day it was written: Vue
 * casts an ABSENT prop whose type includes `Boolean` to `false`, so
 * `zoom?: boolean | string` made every image non-zoomable unless a page wrote
 * `zoom="true"`, and there was no page to notice. `apps/demo/content/docs/3.images.md`
 * is the fixture that renders one of each shape; this is what reads the result.
 *
 * WHAT IT ASSERTS IS THE ISSUE'S OWN ACCEPTANCE. A large original has to expose
 * responsive candidates, a narrow viewport has to be able to pick a smaller one
 * than a desktop, an original narrower than the column must not be distorted,
 * the formats a provider would ruin must carry no `srcset`, a zoomable image
 * has to be one named button with an indicator, a named background has to
 * reach the image, its viewer controls must not
 * cover the image, and `zoom="false"` has to leave an image completely inert.
 *
 * The candidate comparison is arithmetic on the `sizes` and `srcset` the page
 * actually shipped, run through the selection rule a browser uses. The viewer
 * is a layout and touch question, so it uses the Chromium-family browser the
 * other interaction checks already require; `playwright-core` downloads none.
 * Pixel appearance is still outside this check's claim.
 *
 * Run after `build:app`, beside `check:a11y` and `check:seo`, for the same
 * reason — what it reads is the rendered HTML.
 */

import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import type { Browser, Page } from 'playwright-core';
import { chromium } from 'playwright-core';
import { browserPath, missingBrowser, hydrated } from './browser.ts';
import { startBuiltServer } from './built-server.ts';
import { checkMediaViewer } from './media-viewer.ts';

const PORT = Number(process.env.IMAGE_CHECK_PORT ?? 3125);

/** The fixture page, and the only route on the site that renders an image. */
const ROUTE = '/docs/images';
const demoPort = 3135;

/**
 * Viewports, in CSS pixels, at device pixel ratio 1.
 *
 * 320 is the narrowest phone still in use and 412 the commonest Android width;
 * 1440 is a laptop. Fixed DPR because the comparison is about the SLOT, and a
 * retina phone would otherwise be asked for more pixels than a desktop while
 * drawing a smaller picture — true, and not what is under test.
 */
const NARROW = [320, 412];
const DESKTOP = 1440;

type Candidate = { url: string; width: number };

/** `sizes`, as the browser reads it: the first matching clause wins. */
function slotWidth(sizes: string, viewport: number): number {
  for (const clause of sizes.split(',').map((part) => part.trim())) {
    const media = clause.match(/^\((.+?)\)\s+(.+)$/);
    const length = media ? media[2]! : clause;

    if (media) {
      const max = media[1]!.match(/max-width:\s*(\d+(?:\.\d+)?)px/);
      const min = media[1]!.match(/min-width:\s*(\d+(?:\.\d+)?)px/);

      if (max && viewport > Number(max[1])) continue;
      if (min && viewport < Number(min[1])) continue;
    }

    const vw = length.match(/^(\d+(?:\.\d+)?)vw$/);
    if (vw) return (Number(vw[1]) / 100) * viewport;

    const px = length.match(/^(\d+(?:\.\d+)?)px$/);
    if (px) return Number(px[1]);

    throw new Error(`a length this check cannot read: ${length}`);
  }

  throw new Error(`no clause of "${sizes}" matches a ${viewport}px viewport`);
}

/** The candidate a browser picks: the narrowest that still covers the slot. */
function chosen(
  candidates: Candidate[],
  sizes: string,
  viewport: number,
  dpr = 1
): Candidate {
  const needed = slotWidth(sizes, viewport) * dpr;
  const ascending = [...candidates].sort((a, b) => a.width - b.width);

  return ascending.find((c) => c.width >= needed) ?? ascending.at(-1)!;
}

function candidates(srcset: string): Candidate[] {
  return srcset
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [url, descriptor] = part.split(/\s+/);

      return { url: url!, width: Number.parseInt(descriptor ?? '', 10) };
    });
}

/**
 * Every image on the page, keyed by its alt text.
 *
 * FIRST OCCURRENCE WINS, and the one case where that matters is the point:
 * a dark twin carries the SAME alt as the light file, because only one of the
 * two is ever in the accessibility tree and a reader who switched theme has not
 * changed what the picture is of. The twin is found by its source below.
 */
function images(document: Document): Map<string, HTMLImageElement> {
  const found = new Map<string, HTMLImageElement>();

  for (const image of document.querySelectorAll('img')) {
    const alt = image.getAttribute('alt');
    if (alt && !found.has(alt)) found.set(alt, image as HTMLImageElement);
  }

  return found;
}

const FIXTURES = {
  light: 'A documentation site',
  noDimensions: 'The same fixture, with no dimensions declared',
  badge: 'A build badge',
  vector: 'How a source becomes a page',
  compact: 'A compact pipeline',
  animation: 'A spinner, looping',
  inert: 'A decorative ornament, not zoomable',
  documentation: 'A documentation-owned terminal demo'
};

/** The dark twin, which shares the light file's alt and so needs its own handle. */
const DARK_TWIN = 'img[srcset*="screenshot-dark"]';

/** The demo's favicon, which three wiki articles also show in their infobox. */
const FAVICON = '/favicon.svg';
const FAVICON_ARTICLES = [
  '/wiki/lumen-harbour',
  '/wiki/crown-light',
  '/wiki/reed-light'
];

async function main() {
  const executablePath = browserPath();

  if (!executablePath) {
    console.error(missingBrowser('Image check'));
    process.exitCode = 1;
    return;
  }

  const server = startBuiltServer({ port: PORT });
  const demo = startBuiltServer({ port: demoPort, app: 'demo' });
  const browser = await chromium.launch({
    executablePath,
    args: ['--no-sandbox']
  });

  try {
    await Promise.all([server.ready(), demo.ready()]);
    await checkWikiFixtures(`http://localhost:${PORT}`);
    await checkInfoboxFixtures(`http://localhost:${PORT}`);
    await checkInfoboxImage(browser, `http://localhost:${PORT}`);

    for (const route of WIKI_ROUTES) {
      const page = await browser.newPage({
        viewport: { width: 320, height: 900 }
      });
      await page.goto(`http://localhost:${PORT}${route}`);
      await hydrated(page);
      if (route === '/wiki') {
        const image = page.getByRole('img', {
          name: 'Wiki image',
          exact: true
        });
        await image.waitFor();
        if (!(await image.getAttribute('srcset')))
          throw new Error('Wiki article image has no responsive variants');
        await zoomButton(page, 'Wiki image').click();
        await page.getByRole('dialog').waitFor();
        await page.keyboard.press('Escape');
      }
      await page.close();
    }
    const response = await fetch(`http://localhost:${demoPort}${ROUTE}`, {
      headers: { accept: 'text/html' }
    });

    if (!response.ok) {
      throw new Error(
        `${ROUTE} answered ${response.status}. The fixture page is what this ` +
          `check reads; without it nothing renders a ProseImg.`
      );
    }

    const { window } = new JSDOM(await response.text());
    const found = images(window.document);
    const failures: string[] = [];

    for (const [name, alt] of Object.entries(FIXTURES)) {
      if (!found.has(alt))
        failures.push(`the ${name} fixture is not on ${ROUTE}`);
    }

    const dark = window.document.querySelector(
      DARK_TWIN
    ) as HTMLImageElement | null;
    if (!dark) failures.push(`the dark twin is not on ${ROUTE}`);

    if (!failures.length) {
      for (const alt of [FIXTURES.badge, FIXTURES.documentation]) {
        const image = found.get(alt)!;
        const src = image.getAttribute('src') ?? '';
        if (!src.includes('/_duxt/media/'))
          failures.push(`${alt} has no documentation media URL: ${src}`);
        const loaded = await fetch(`http://localhost:${demoPort}${src}`);
        if (
          !loaded.ok ||
          !loaded.headers.get('content-type')?.startsWith('image/')
        )
          failures.push(`${alt} did not load an image (${loaded.status})`);
      }
      const gif = found.get(FIXTURES.documentation)?.getAttribute('src') ?? '';
      const tape = await fetch(
        `http://localhost:${demoPort}${gif.replace(/\.gif$/, '.tape')}`
      );
      if (tape.status !== 404)
        failures.push(`documentation tape is public (${tape.status})`);
      failures.push(...responsive(found, dark!));
      failures.push(...passThrough(found));
      failures.push(...backdrop(found));
      failures.push(
        ...(await demoFavicon(browser, `http://localhost:${demoPort}`))
      );
      for (const alt of Object.values(FIXTURES)) {
        if (
          window.document.querySelector(
            `button[aria-label="Enlarge image: ${alt}"]`
          )
        ) {
          failures.push(
            `the zoom control for "${alt}" appears before hydration`
          );
        }
      }
      await checkZoomAffordance(browser, `http://localhost:${demoPort}`);
      await checkViewerAcrossResize(browser, `http://localhost:${demoPort}`);
      await checkViewerWhileCandidateLoads(
        browser,
        `http://localhost:${demoPort}`
      );
      await checkMediaViewer(browser, {
        url: `http://localhost:${demoPort}${ROUTE}`,
        trigger: `Enlarge image: ${FIXTURES.light}`
      });
      for (const width of [DESKTOP, 412])
        failures.push(...(await viewer(browser, width)));
    }

    if (failures.length) {
      console.error(`\nImage check failed:\n  - ${failures.join('\n  - ')}\n`);
      process.exitCode = 1;
      return;
    }

    console.log(
      `Image check passed over ${Object.keys(FIXTURES).length} images on ${ROUTE} ` +
        `(including a non-overlapping viewer control).`
    );
  } catch (error) {
    console.error(`\nImage check could not run: ${String(error)}`);
    if (server.stderr().trim()) console.error(server.stderr().trim());
    process.exitCode = 1;
  } finally {
    await browser.close();
    await Promise.all([server.stop(), demo.stop()]);
  }
}

/** The demo serves its favicon, links it, and draws it in the wiki. */
async function demoFavicon(
  browser: Browser,
  origin: string
): Promise<string[]> {
  const failures: string[] = [];
  const served = await fetch(origin + FAVICON);
  const type = served.headers.get('content-type');
  if (served.status !== 200 || !type?.startsWith('image/svg+xml'))
    failures.push(
      `the demo's ${FAVICON} is not served as an SVG (${served.status}, ${type})`
    );

  const start = await fetch(origin, { headers: { accept: 'text/html' } });
  const { document } = new JSDOM(await start.text()).window;
  if (!document.head.querySelector(`link[rel="icon"][href="${FAVICON}"]`))
    failures.push(`the demo's start page does not link ${FAVICON}`);

  const page = await browser.newPage();
  try {
    for (const route of FAVICON_ARTICLES) {
      await page.goto(origin + route);
      const loaded = await page
        .locator(`[data-infobox] img[src="${FAVICON}"]`)
        .evaluate(async (element) => {
          const image = element as HTMLImageElement;
          image.loading = 'eager';
          await image.decode().catch(() => {});
          return image.naturalWidth > 0;
        });
      if (!loaded) failures.push(`${route}: the infobox image did not load`);
    }
  } finally {
    await page.close();
  }

  return failures;
}

/** The viewer's close control occupies its own surface, never the image. */
async function viewer(browser: Browser, width: number): Promise<string[]> {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    reducedMotion: 'reduce'
  });
  const page = await context.newPage();

  try {
    await page.goto(`http://localhost:${demoPort}${ROUTE}`, {
      waitUntil: 'networkidle',
      timeout: 60_000
    });

    await hydrated(page);
    const image = page.locator(`img[alt="${FIXTURES.light}"]`).first();
    const trigger = zoomButton(page, FIXTURES.light);
    await trigger.waitFor();
    const pageImageBox = await image.boundingBox();

    await trigger.click();

    const dialog = page.getByRole('dialog');
    const viewed = dialog.locator(`img[alt="${FIXTURES.light}"]`).first();
    const close = dialog.getByRole('button', { name: 'Close image viewer' });

    await dialog.waitFor({ state: 'visible' });

    // MEASURE A LOADED IMAGE. The viewer's picture is sized by its own pixels
    // (`w-auto h-auto` inside a max box), so until the file arrives it is a 0px
    // box — and measuring it straight after the dialog opens made this check a
    // race: green on one CI run, "the 0px viewer image" on the next, with no
    // change to either. A file that never loads is a failure of its own.
    const loaded = await viewed.evaluate(
      (image: HTMLImageElement) =>
        new Promise<string | null>((resolve) => {
          if (image.complete)
            return resolve(image.naturalWidth > 0 ? null : 'broken');
          const timer = setTimeout(() => resolve('timeout'), 30_000);
          image.addEventListener(
            'load',
            () => (clearTimeout(timer), resolve(null)),
            { once: true }
          );
          image.addEventListener(
            'error',
            () => (clearTimeout(timer), resolve('broken')),
            { once: true }
          );
        })
    );

    if (loaded) {
      return [
        loaded === 'timeout'
          ? 'the viewer image did not load within 30 seconds'
          : `the viewer image failed to load (${await viewed.getAttribute('src')})`
      ];
    }

    const [imageBox, closeBox] = await Promise.all([
      viewed.boundingBox(),
      close.boundingBox()
    ]);

    if (!imageBox) return ['the opened viewer draws no measurable image'];
    if (!closeBox)
      return ['the opened viewer draws no measurable close control'];
    if (!pageImageBox)
      return ['the fixture page draws no measurable image to enlarge'];

    const overlaps =
      closeBox.x < imageBox.x + imageBox.width &&
      closeBox.x + closeBox.width > imageBox.x &&
      closeBox.y < imageBox.y + imageBox.height &&
      closeBox.y + closeBox.height > imageBox.y;

    const failures: string[] = [];

    if (overlaps) {
      failures.push(
        'the viewer close control covers the image instead of occupying its own surface'
      );
    }

    if (width === DESKTOP && imageBox.width <= pageImageBox.width) {
      failures.push(
        `the ${Math.round(imageBox.width)}px viewer image is no wider than its ` +
          `${Math.round(pageImageBox.width)}px in-page version`
      );
    }

    await page.keyboard.press('+');
    const zoomOut = dialog.getByRole('button', { name: 'Zoom out' });
    if (!(await zoomOut.isEnabled()))
      failures.push(`the viewer did not zoom from the keyboard at ${width}px`);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await page.waitForFunction(
      (element) => document.activeElement === element,
      await trigger.elementHandle(),
      { timeout: 5000 }
    );
    return failures;
  } finally {
    await context.close();
  }
}

/** A large original, and what each viewport is handed of it. */
function responsive(
  found: Map<string, HTMLImageElement>,
  dark: HTMLImageElement
): string[] {
  const failures: string[] = [];

  for (const [alt, image] of [
    [FIXTURES.light, found.get(FIXTURES.light)!],
    ['the dark twin', dark],
    [FIXTURES.noDimensions, found.get(FIXTURES.noDimensions)!]
  ] as const) {
    const srcset = image.getAttribute('srcset');
    const sizes = image.getAttribute('sizes');

    if (!srcset || !sizes) {
      failures.push(
        `"${alt}" ships no ${!srcset ? 'srcset' : 'sizes'} — the whole original ` +
          `is downloaded whatever the screen`
      );
      continue;
    }

    const list = candidates(srcset);

    if (list.length < 2) {
      failures.push(
        `"${alt}" offers ${list.length} candidate, which is no choice`
      );
      continue;
    }

    const desktop = chosen(list, sizes, DESKTOP);

    for (const viewport of NARROW) {
      const narrow = chosen(list, sizes, viewport);

      if (narrow.width >= desktop.width) {
        failures.push(
          `"${alt}" hands a ${viewport}px viewport ${narrow.width}w, which is ` +
            `no smaller than the ${desktop.width}w a ${DESKTOP}px one gets`
        );
      }
    }
  }

  /**
   * An original narrower than the column. Every candidate has to keep the
   * original's ratio — 4:1 here — because a badge stretched to fill the prose
   * column is the failure this fixture exists for.
   */
  const badge = found.get(FIXTURES.badge)!;

  failures.push(...undistorted(badge.getAttribute('srcset'), BADGE_RATIO));

  return failures;
}

/**
 * The size ipx writes into its parameter segment, or null when none is there.
 *
 * `@nuxt/image`'s ipx provider maps `resize` to `s` and formats it
 * `s_WIDTHxHEIGHT`, then builds the URL as `joinURL(baseURL, params, src)` — so
 * the parameters are ONE PATH SEGMENT and the delimiter before `s_` is a slash,
 * never an underscore. Operations join with `&`, so a second modifier would put
 * it mid-segment (`f_webp&s_160x40`); both delimiters are accepted here so that
 * adding a format or a quality does not quietly blind the check.
 *
 * A candidate carrying only `w_` returns null on purpose: with no height in the
 * URL there is no ratio to read, and that is an unanswered question rather than
 * a pass.
 */
export function candidateSize(
  url: string
): { width: number; height: number } | null {
  const size = url.match(/(?:^|[/&])s_(\d+)x(\d+)(?=[/&]|$)/);

  if (!size) return null;

  return { width: Number(size[1]), height: Number(size[2]) };
}

/** The fixture badge's own ratio: a 160x40 original is 4:1. */
const BADGE_RATIO = 4;

/** How far a candidate may drift from the original's ratio before it is a defect. */
const RATIO_TOLERANCE = 0.02;

/**
 * Every candidate of an original narrower than the column keeps its ratio.
 *
 * SILENCE IS A FAILURE HERE, and that is the whole point of the function. The
 * assertion this replaces looked for `_s_` where the page ships `/s_`, so it
 * matched nothing, skipped every candidate and reported success — and its call
 * site read `if (badgeSrcset)`, so an image that had lost its `srcset` was
 * skipped too. It passed loudest exactly when it had learned nothing, which is
 * the finding this file was written to answer, reproduced inside the file. Both
 * silences are defects now: an unreadable candidate means the URL grammar moved
 * under the check, and a missing `srcset` is the regression the fixture is for.
 */
export function undistorted(srcset: string | null, ratio: number): string[] {
  if (!srcset?.trim()) {
    return [
      'the badge ships no srcset, so nothing says a small original keeps its ' +
        'shape — that is the regression this fixture exists to catch'
    ];
  }

  const failures: string[] = [];

  for (const { url } of candidates(srcset)) {
    const size = candidateSize(url);

    if (!size) {
      failures.push(
        `no size can be read from the badge candidate ${url}, so its ratio ` +
          'went unchecked — the URL grammar has moved under this check'
      );
      continue;
    }

    if (Math.abs(size.width / size.height - ratio) > RATIO_TOLERANCE) {
      failures.push(`the badge is distorted at ${size.width}x${size.height}`);
    }
  }

  return failures;
}

/** A vector and an animation are served exactly as committed. */
function passThrough(found: Map<string, HTMLImageElement>): string[] {
  const failures: string[] = [];

  for (const [name, alt] of [
    ['vector', FIXTURES.vector],
    ['animation', FIXTURES.animation]
  ] as const) {
    const image = found.get(alt)!;

    if (image.hasAttribute('srcset')) {
      failures.push(
        `the ${name} carries a srcset — a provider has been let at a file it ruins`
      );
    }

    if (!/\.(svg|gif)$/i.test(image.getAttribute('src') ?? '')) {
      failures.push(
        `the ${name} is served from ${image.getAttribute('src')}, not its own file`
      );
    }
  }

  return failures;
}

/**
 * A named background reaches the image as custom properties AND as the class
 * that reads them — one without the other paints nothing — and an image that
 * names none carries neither.
 */
function backdrop(found: Map<string, HTMLImageElement>): string[] {
  const failures: string[] = [];
  const vector = found.get(FIXTURES.vector)!;
  const style = vector.getAttribute('style') ?? '';

  if (
    !style.includes('--duxt-img-bg:') ||
    !style.includes('--duxt-img-bg-dark:')
  ) {
    failures.push(
      `the vector names a background for both themes, but its style is "${style}"`
    );
  }

  if (!vector.className.includes('bg-(--duxt-img-bg)')) {
    failures.push(
      'the vector carries its background colours but not the class that paints them'
    );
  }

  const badge = found.get(FIXTURES.badge)!;

  if ((badge.getAttribute('style') ?? '').includes('--duxt-img-bg')) {
    failures.push('the badge names no background, but was given one');
  }

  return failures;
}

function zoomButton(page: Page, alt: string) {
  return page.getByRole('button', {
    name: `Enlarge image: ${alt}`,
    exact: true
  });
}

export async function checkViewerAcrossResize(
  browser: Browser,
  origin: string
) {
  // Chromium picks a wider page image at 800px, the width of a turned phone.
  const page = await browser.newPage({
    viewport: { width: 620, height: 900 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce'
  });

  try {
    await page.goto(origin + ROUTE);
    await hydrated(page);
    const trigger = zoomButton(page, FIXTURES.light);
    await trigger.waitFor();
    const image = await page
      .getByAltText(FIXTURES.light, { exact: true })
      .first()
      .elementHandle();
    const initialSrc = await image.evaluate((img) =>
      img instanceof HTMLImageElement ? img.currentSrc : ''
    );
    if (!initialSrc) throw new Error('the page image has no selected source');

    await trigger.click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await page.keyboard.press('+');
    const zoomLevel = dialog.getByText('150%', { exact: true });
    await zoomLevel.waitFor({ timeout: 5000 });

    await page.setViewportSize({ width: 800, height: 900 });
    await page.waitForFunction(
      ({ img, initialSrc }) =>
        img instanceof HTMLImageElement &&
        img.currentSrc !== initialSrc &&
        img.complete &&
        img.naturalWidth > 0,
      { img: image, initialSrc },
      { timeout: 5000 }
    );

    if (!(await zoomLevel.isVisible())) {
      throw new Error(
        'switching the responsive image candidate closes the viewer or resets its zoom'
      );
    }
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await page.waitForFunction(
      (element) => document.activeElement === element,
      await trigger.elementHandle(),
      { timeout: 5000 }
    );
  } finally {
    await page.close();
  }
}

/** A phone turned on a slow line: closed before the new candidate arrives. */
export async function checkViewerWhileCandidateLoads(
  browser: Browser,
  origin: string
) {
  const page = await browser.newPage({
    viewport: { width: 620, height: 900 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce'
  });
  const { promise: arrived, resolve: arrive } = Promise.withResolvers<void>();

  try {
    await page.goto(origin + ROUTE);
    await hydrated(page);
    const trigger = zoomButton(page, FIXTURES.light);
    await trigger.click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await page.waitForLoadState('networkidle');

    await page.route('**/_ipx/**', async (route) => {
      await arrived;
      await route.continue();
    });
    await page.setViewportSize({ width: 800, height: 900 });
    await page.waitForFunction(
      (alt) =>
        [...document.querySelectorAll('img')].some(
          (image) =>
            image.alt === alt &&
            !image.closest('[role="dialog"]') &&
            image.getClientRects().length > 0 &&
            !image.complete
        ),
      FIXTURES.light,
      { timeout: 5000 }
    );
    if (!(await dialog.isVisible()))
      throw new Error('a loading image candidate closes the viewer');

    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await page
      .waitForFunction(
        (label) => document.activeElement?.getAttribute('aria-label') === label,
        `Enlarge image: ${FIXTURES.light}`,
        { timeout: 5000 }
      )
      .catch(() => {
        throw new Error(
          'closing the viewer while a candidate loads does not return focus to the image button'
        );
      });
  } finally {
    arrive();
    await page.unrouteAll({ behavior: 'wait' });
    await page.close();
  }
}

export async function checkZoomAffordance(browser: Browser, origin: string) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 }
  });
  try {
    await page.goto(origin + ROUTE);
    await hydrated(page);

    for (const alt of [
      'A compact table diagram',
      'A compact table screenshot'
    ]) {
      const image = page.getByRole('cell').getByAltText(alt, { exact: true });
      await image.scrollIntoViewIfNeeded();
      await image.evaluate((img: HTMLImageElement) => img.decode());
      const gaps = await image.evaluate((img: HTMLImageElement) => {
        const frame = img.parentElement!;
        const frameBox = frame.getBoundingClientRect();
        const picture = img.getBoundingClientRect();
        const border = getComputedStyle(frame);
        return [
          picture.top - frameBox.top - parseFloat(border.borderTopWidth),
          picture.left - frameBox.left - parseFloat(border.borderLeftWidth),
          frameBox.bottom -
            picture.bottom -
            parseFloat(border.borderBottomWidth),
          frameBox.right - picture.right - parseFloat(border.borderRightWidth)
        ];
      });
      if (gaps.some((gap) => gap < 0 || gap > 4)) {
        throw new Error(
          `"${alt}" has inner frame gaps of ${gaps.join(', ')} px`
        );
      }
    }

    const compactImage = page.getByAltText(FIXTURES.compact, { exact: true });
    const compactButton = zoomButton(page, FIXTURES.compact);
    await compactImage.scrollIntoViewIfNeeded();
    await compactButton.waitFor();
    const [picture, indicator] = await Promise.all([
      compactImage.boundingBox(),
      compactButton.locator('[aria-hidden="true"]').first().boundingBox()
    ]);
    if (!picture || !indicator || indicator.y < picture.y + picture.height) {
      throw new Error('the compact zoom indicator overlaps the picture');
    }
    await compactButton.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('dialog').waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    if (
      !(await compactButton.evaluate(
        (button) => button === document.activeElement
      ))
    ) {
      throw new Error(
        'closing the viewer does not return focus to the compact image button'
      );
    }

    const narrowAlt = 'A narrow spinner';
    await page
      .getByAltText(narrowAlt, { exact: true })
      .scrollIntoViewIfNeeded();
    const narrowIndicator = zoomButton(page, narrowAlt)
      .locator('[aria-hidden="true"]')
      .first();
    await narrowIndicator.scrollIntoViewIfNeeded();
    const bounds = await narrowIndicator.boundingBox();
    if (!bounds) throw new Error('the narrow spinner has no zoom indicator');
    await page.mouse.click(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2
    );
    await page.getByRole('dialog').waitFor({ timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });

    for (const alt of [
      FIXTURES.badge,
      FIXTURES.vector,
      FIXTURES.animation,
      FIXTURES.inert
    ]) {
      const image = page.getByAltText(alt, { exact: true });
      await image.scrollIntoViewIfNeeded();
      await image.evaluate((img: HTMLImageElement) => img.decode());
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(resolve))
      );
      if (await zoomButton(page, alt).count()) {
        throw new Error(`"${alt}" offers zoom at its displayed size`);
      }
    }

    await page.setViewportSize({ width: 640, height: 900 });
    await page
      .getByAltText(FIXTURES.vector, { exact: true })
      .scrollIntoViewIfNeeded();
    await zoomButton(page, FIXTURES.vector).waitFor();
    await page.setViewportSize({ width: 1280, height: 900 });
    await zoomButton(page, FIXTURES.vector).waitFor({ state: 'detached' });

    // Hold the actual lazy request until after hydration, then fail it.
    let failImage!: () => void;
    const pending = new Promise<void>((resolve) => {
      failImage = resolve;
    });
    await page.route('**/pipeline.svg?compact', async (route) => {
      await pending;
      await route.abort();
    });
    try {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await hydrated(page);
      await compactImage.scrollIntoViewIfNeeded();
      if (await compactButton.count())
        throw new Error('pending image offers zoom');
    } finally {
      failImage();
    }
    const loaded = await compactImage.evaluate((img: HTMLImageElement) =>
      img.decode().then(
        () => true,
        () => false
      )
    );
    if (loaded || (await compactButton.count()))
      throw new Error('failed image offers zoom or the fixture did not fail');
  } finally {
    await page.close();
  }
}

// Guarded so the seams above can be imported by `tests/check-images.test.ts`
// without this starting a server. `pnpm check:images` still runs it.
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
