#!/usr/bin/env node
import { TERMINAL_LANDING, TERMINAL_ROUTE } from './terminal-fixture.ts';
import { COMPARISON_ROUTE } from './comparison-fixture.ts';
import {
  assertDemoDocsHead,
  assertDemoSidebarAlignment
} from './demo-sidebar.ts';
import { checkWikiFixtures, WIKI_ROUTES } from './wiki-fixture.ts';
import { checkInfoboxFixtures, INFOBOX_ROUTES } from './infobox-fixture.ts';
import {
  assertWikiReadingLayout,
  WIKI_DEMO_ROUTES,
  WIKI_READING_ROUTE
} from './wiki-demo.ts';
import {
  checkMathAssetsAndExports,
  checkMathFixture,
  MATH_ROUTE
} from './math-fixture.ts';

/**
 * Fails the build when a page scrolls sideways on a phone.
 *
 * WHY THIS EXISTS. #91 was `/getting-started` overflowing the document by 56px
 * at 320px, and three of duxt's own pages did the same: the title row is
 * `nowrap`, the copy control is `shrink-0` by choice, and an `<h1>` keeps
 * `min-width: auto` — so a title whose longest word is wide at `text-4xl` pins
 * the row at that word's min-content and the page is simply wider than the
 * screen. It had been that way for as long as the header had existed, on the
 * documentation's own entry point, and **every gate was green**: `check:a11y`
 * runs axe under jsdom, which has no layout at all and reports the two rules
 * that would need one (`color-contrast`, `target-size`) as skipped rather than
 * passed; `check:images` does arithmetic on `sizes` and `srcset` rather than
 * measuring anything; `check:keyboard` drives a real browser but asks only what
 * a key does, at one desktop viewport. A width nothing measures is a width
 * nothing protects.
 *
 * NO BROWSER IS DOWNLOADED — see `browser.ts`. This is the second caller of it,
 * and the reason finding one moved out of `check-keyboard.ts`.
 *
 * WHAT IT ASSERTS, and why it is two things rather than one:
 *
 *   - **The document does not scroll horizontally.** `scrollWidth` against
 *     `clientWidth` on the root element, which is the reader's own complaint
 *     stated in one number, and the number the issue was measured in.
 *   - **Nothing the reader needs was hidden to achieve that.** The heading is
 *     not clipped inside its own box, and the copy control still lies fully
 *     within the viewport. Without this, `overflow-hidden` on the row or
 *     `truncate` on the title passes the first assertion while destroying the
 *     page — and #91's own conclusion was that a clipped title is worse than a
 *     wrapped control. The check has to be unable to accept the cure it warns
 *     against.
 *
 * CONTENT THAT IS LEGITIMATELY WIDE IS NOT THE SUBJECT. A code fence, a wide
 * table and a mermaid diagram are all wider than a 320px column and all sit in
 * their own `overflow-x: auto` scroller, so they never reach the document's
 * scroll width — which is exactly the distinction the first assertion draws for
 * free, and why `/adr` (whose body is a table far wider than the phone) is one
 * of the routes below rather than an exception to them.
 *
 * THE WIDTHS ARE 320 AND 412, the same pair `check:images` uses: the narrowest
 * phone still in use, and the commonest Android width. 320 is where the header
 * broke; 412 is where it did not, and a check that only ever looked at the
 * breaking width could not tell a fix from a change that moved the breakage.
 * 1920 and 2560 are the wide screens `--duxt-container-width` is for (#200),
 * and every width is measured with the token at both values. On a wide
 * screen `shape` also asserts where the columns sit, since nothing overflows
 * there whichever way the layout goes wrong.
 *
 * Run after `build:app`, beside `check:a11y`, `check:seo`, `check:images` and
 * `check:keyboard`, for the same reason — what it measures is the built site.
 */

import type { Browser, Locator, Page } from 'playwright-core';
import { chromium } from 'playwright-core';
import { browserPath, missingBrowser, hydrated } from './browser.ts';
import { startBuiltServer } from './built-server.ts';

const demoPort = 3136;
const PORT = Number(process.env.OVERFLOW_CHECK_PORT ?? 3127);

/** In CSS pixels, at device pixel ratio 1. */
const WIDTHS = [320, 412, 1920, 2560];

/**
 * Both values of `--duxt-container-width` (#200): the default `none`, the wide
 * layout, and the centred `90rem`, which the check-only fixture sets for a
 * request. A token nothing measures at both values is a token whose
 * other value nobody protects.
 */
const CONTAINERS = [
  { name: 'wide', query: '' },
  { name: 'centred', query: 'fixture-container=90rem' }
] as const;

/**
 * One page of each kind that draws a different header or a different body.
 *
 * Deliberately a handful rather than a crawl: every route costs two page loads,
 * this runs inside `pnpm check`, and the failure is a property of the SHELL —
 * the header row, the banners, the version switcher — which repeats on every
 * page of a kind. A crawl would buy the 2,918th instance of the same six
 * answers. The reason beside each one is what makes it replaceable: swap a
 * route when its reason stops being true, not because a list grew stale.
 */
/** A page in PHP with fallback links to both Go and Rust. */
const EDITION_ROUTE = '/php/only-php';

/** A sidebar opened as a sheet on a phone: the menu, or the page's outline. */
const SHEET = '[data-mobile="true"][role="dialog"]';

/** A demo fixture: ten products in one comparison table. */
const TOOLS_ROUTE = '/docs/comparison';

const ROUTES: { path: string; why: string; demo?: boolean }[] = [
  { path: '/', why: 'the landing layout — hero, showcase, tabs, no article' },
  {
    path: '/getting-started/installation',
    why: "#91's own page: a written page whose title is one unbreakable word"
  },
  {
    path: '/create',
    why: 'the theme sidebar, mobile toolbar and full-height app preview'
  },
  {
    path: '/de-DE/create',
    why: 'the same page with longer words'
  },
  {
    path: '/create-preview',
    why: 'the component grid, code tabs and localised Markdown examples'
  },
  {
    path: '/checkout/sources/sources',
    why: 'a written page carrying code fences far wider than the column'
  },
  {
    path: '/adr',
    why: 'a generated index whose body is a table far wider than the column'
  },
  {
    path: '/docs',
    demo: true,
    why: 'a versioned section — the version switcher and banners ride along'
  },
  {
    path: MATH_ROUTE,
    demo: true,
    why: 'a display equation wider than the phone column'
  },
  ...WIKI_ROUTES.map((path) => ({
    path,
    why: 'a rendered wiki page type, including virtual categories'
  })),
  ...INFOBOX_ROUTES.map((path) => ({
    path,
    why: 'infobox facts and scoped query tables, including translated filters'
  })),
  ...[...WIKI_DEMO_ROUTES, WIKI_READING_ROUTE, '/wiki/wanted'].map((path) => ({
    path,
    demo: true,
    why: 'the published wiki guide’s article facts and category members'
  })),
  {
    path: '/changelog/v0.5.0',
    demo: true,
    why: 'a release page: its date and compare link in a row below the title'
  },
  {
    path: '/docs/images',
    demo: true,
    why: 'the image fixture: one picture of each shape'
  },
  {
    path: TERMINAL_ROUTE,
    why: 'terminal sessions with lines wider than a phone, and a recording'
  },
  {
    path: TERMINAL_LANDING,
    why: 'the hero window with terminal tabs, which stay on a phone'
  },
  {
    path: COMPARISON_ROUTE,
    why: 'a comparison table wider than a phone, in a scroller of its own'
  },
  {
    path: EDITION_ROUTE,
    why: 'an edition page: the edition switcher in the sidebar head (#194)'
  },
  {
    path: TOOLS_ROUTE,
    demo: true,
    why: 'a comparison of ten products in one table'
  }
];

/** What one route at one width looks like from the outside. */
type Measured = {
  status: number;
  /** `scrollWidth - clientWidth` on the root element. The reader's complaint. */
  overflow: number;
  viewport: number;
  /** How far the heading's own text spills out of the heading's box. */
  headingClipped: number;
  headingText: string | null;
  /** How far the copy control lies outside the viewport, if it renders. */
  controlOutside: number;
  /** The widest things that escape, deepest first — diagnosis, not assertion. */
  escaping: { tag: string; classes: string; right: number; text: string }[];
};

/**
 * Everything the assertions need, read in one pass in the page.
 *
 * The escaping-element list exists because `scrollWidth - clientWidth` says
 * that a page is too wide and nothing about what made it so — and the answer is
 * never obvious from the source, since the culprit is whichever box could not
 * give rather than whichever box is widest. Anything inside a scroller is
 * filtered out: it cannot move the document, so naming it would bury the one
 * element that can.
 */
function measure() {
  const de = document.documentElement;
  const viewport = de.clientWidth;

  const scrolls = (element: Element) => {
    for (let node = element.parentElement; node && node !== de;) {
      const overflowX = getComputedStyle(node).overflowX;
      if (overflowX !== 'visible' && overflowX !== 'clip') return true;
      node = node.parentElement;
    }

    return false;
  };

  const escaping = [...document.querySelectorAll<HTMLElement>('main *')]
    .map((element) => ({ element, box: element.getBoundingClientRect() }))
    .filter(({ box }) => box.width > 0 && box.right > viewport + 0.5)
    .filter(({ element }) => !scrolls(element))
    .map(({ element, box }) => ({
      tag: element.tagName.toLowerCase(),
      classes: (element.getAttribute('class') ?? '').slice(0, 70),
      right: Math.round(box.right * 10) / 10,
      text: (element.textContent ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 40),
      depth: (() => {
        let depth = 0;
        for (let node = element; node.parentElement; node = node.parentElement)
          depth++;
        return depth;
      })()
    }))
    .sort((a, b) => b.depth - a.depth || b.right - a.right)
    .slice(0, 6);

  const heading = document.querySelector('main h1');
  const control = document.querySelector<HTMLElement>('[data-duxt-copy-page]');
  const controlBox = control?.getBoundingClientRect();

  return {
    overflow: de.scrollWidth - de.clientWidth,
    viewport,
    headingClipped: heading
      ? Math.max(0, heading.scrollWidth - heading.clientWidth)
      : 0,
    headingText: heading?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
    controlOutside: controlBox
      ? Math.round(
          Math.max(0, controlBox.right - viewport, -controlBox.left) * 10
        ) / 10
      : 0,
    escaping: escaping.map(({ depth: _depth, ...rest }) => rest)
  };
}

async function main() {
  const executablePath = browserPath();

  if (!executablePath) {
    console.error(missingBrowser('Overflow check'));
    process.exitCode = 1;
    return;
  }

  const server = startBuiltServer({ port: PORT });
  const demo = startBuiltServer({ port: demoPort, app: 'demo' });

  // `--no-sandbox` because CI and this repo's containers run as root, where
  // Chromium's own sandbox refuses to start. Nothing untrusted is loaded here.
  const browser = await chromium.launch({
    executablePath,
    args: ['--no-sandbox']
  });

  try {
    await Promise.all([server.ready(), demo.ready()]);
    await checkWikiFixtures(`http://localhost:${PORT}`);
    await checkInfoboxFixtures(`http://localhost:${PORT}`);

    const { failures, notes } = await sweep(browser);

    if (failures.length) {
      console.error(
        `\nOverflow check failed:\n\n${failures.join('\n\n')}\n\n` +
          '  A page wider than the screen is a page the reader drags sideways ' +
          'to read.\n  The fix is to let something in the row give — not to ' +
          'hide what overflowed.\n'
      );
      process.exitCode = 1;
      return;
    }

    console.log(`Overflow check passed.\n  ${notes.join('\n  ')}`);
  } catch (error) {
    console.error(`\nOverflow check could not run: ${String(error)}`);
    if (server.stderr().trim()) console.error(server.stderr().trim());
    process.exitCode = 1;
  } finally {
    await browser.close();
    await Promise.all([server.stop(), demo.stop()]);
  }
}

/**
 * Passes over the pages that run side by side. Each has a browser context of its
 * own. CI gives each container a runner for its phones and one for its desktops.
 * The report keeps the order of the list.
 */
const PARALLEL =
  process.env.GITHUB_ACTIONS === 'true' &&
  process.env.DUXT_DOCS_RELEASES === 'few'
    ? 8
    : 4;

async function sweep(browser: Browser) {
  const part = process.env.CI_CHECK_PART;
  const passes = CONTAINERS.flatMap((container) =>
    WIDTHS.map((width) => ({ container, width }))
  ).filter(({ container, width }) => {
    const screen = width < 1024 ? 'phone' : 'desktop';
    return !part || part === `${container.name}-${screen}`;
  });
  if (!passes.length) throw new Error(`Unknown overflow part ${part}`);
  const results: Awaited<ReturnType<typeof pass>>[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (next < passes.length) {
        const index = next++;
        const { container, width } = passes[index]!;
        results[index] = await pass(browser, container, width);
      }
    })
  );
  return {
    failures: results.flatMap((result) => result.failures),
    notes: results.map((result) => result.note)
  };
}

// Background requests can keep the landing page busy indefinitely.
// Wait for the DOM and fonts that determine the controls' actual geometry.
async function openForLayout(page: Page, address: string) {
  const response = await page.goto(address, {
    waitUntil: 'load',
    timeout: 60_000
  });
  if (response?.status() !== 200)
    throw new Error(
      `${address} returned ${response?.status() ?? 'no response'}`
    );
  await hydrated(page);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((done) => requestAnimationFrame(() => done()));
  });
}

/** Every page at one width and one container. */
async function pass(
  browser: Browser,
  container: (typeof CONTAINERS)[number],
  width: number
) {
  const failures: string[] = [];
  const context = await browser.newContext({
    viewport: { width, height: 900 }
  });
  const page = await context.newPage();
  let widest = 0;

  try {
    if (width === 1920) {
      // Exercise both the desktop outline button and the wide contents column.
      for (const sidebarWidth of [1152, width]) {
        await page.setViewportSize({ width: sidebarWidth, height: 900 });
        for (const assertSidebar of [
          assertDemoSidebarAlignment,
          assertDemoDocsHead
        ])
          await assertSidebar(
            page,
            `http://localhost:${demoPort}`,
            container.name === 'centred' ? '90rem' : 'none'
          ).catch((error) => failures.push(String(error)));
      }
    }
    if (width === 320 && container.name === 'wide') {
      await checkMathAssetsAndExports(
        page,
        `http://localhost:${demoPort}`
      ).catch((error) => {
        failures.push(
          `  ${MATH_ROUTE} asset or Markdown export check failed: ${String(error)}`
        );
      });
    }
    for (const route of ROUTES) {
      const response = await page.goto(
        url(route.path, container.query, route.demo ? demoPort : PORT),
        {
          waitUntil: 'load',
          timeout: 60_000
        }
      );

      const status = response?.status() ?? 0;

      // A route that stopped existing must not pass by rendering a 404 that
      // happens to fit — the reason it was chosen is gone either way.
      if (status !== 200) {
        failures.push(
          `  ${route.path} answered ${status} at ${width}px, so nothing ` +
            `about it was measured.\n  It is on the list because it is ` +
            `${route.why}; give the list a route that still is.`
        );
        continue;
      }

      await hydrated(page);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      if (route.path === MATH_ROUTE && width < 1024 && response) {
        await checkMathFixture(page, response).catch((error) => {
          failures.push(`  ${MATH_ROUTE} at ${width}px: ${String(error)}`);
        });
      }
      const measured: Measured = {
        status,
        ...(await page.evaluate(measure))
      };

      if (route.path === WIKI_READING_ROUTE && width >= 1920) {
        await assertWikiReadingLayout(page, container.name === 'centred').catch(
          (error) =>
            failures.push(
              `  ${route.path} at ${width}px (${container.name}): ${String(error)}`
            )
        );
      }

      widest = Math.max(widest, measured.overflow);
      failures.push(
        ...verdict(route, `${width}px (${container.name})`, measured)
      );

      // The tree scrolls up and down only. A group's room for focus rings
      // once reached past its edge and drew a sideways scrollbar under it.
      if (width >= 1024) {
        const sideways = await page.evaluate(() => {
          const tree = document.querySelector('[data-duxt-sidebar-tree]');
          if (!tree) return 0;
          // What the reader can scroll to, not what is clipped: a hidden
          // overflow still counts in scrollWidth.
          const { overflowX } = getComputedStyle(tree);
          if (overflowX === 'hidden' || overflowX === 'clip') return 0;
          return tree.scrollWidth - tree.clientWidth;
        });
        if (sideways > 0)
          failures.push(
            `  ${route.path} at ${width}px (${container.name}): the sidebar tree scrolls ${sideways}px sideways.`
          );
      }

      if (route.path === EDITION_ROUTE && width >= 1024)
        failures.push(
          ...(await checkEditionSwitcher(
            page.locator(
              '[data-duxt-sidebar-column] [data-duxt-edition-switch]'
            ),
            `  ${EDITION_ROUTE} at ${width}px (${container.name})`
          ))
        );

      if (
        width === 1920 &&
        container.name === 'wide' &&
        route.path === EDITION_ROUTE
      ) {
        failures.push(...(await page.evaluate(sidebarSpacing)));
      }
    }
  } finally {
    await context.close();
  }

  if (width < 1024 && container.name === 'wide')
    failures.push(...(await mobile(browser, width)));

  if (width < 1024 && container.name === 'wide')
    failures.push(...(await editionSheet(browser, width)));

  if (width < 1024 && container.name === 'wide')
    failures.push(...(await toolsTable(browser, width)));

  if (width >= 1920 && ROUTES.some((route) => route.path === SHAPE_ROUTE))
    failures.push(...(await shape(browser, width, container.name)));

  return {
    failures,
    note:
      `${width}px ${container.name}: ${ROUTES.length} pages, widest overflow ${widest}px ` +
      '(0 is the bar)'
  };
}

function sidebarSpacing(): string[] {
  const column = document.querySelector('[data-duxt-sidebar-column]');
  const header = document.querySelector('header');
  const head = column?.querySelector('[data-duxt-sidebar-head]');
  const firstControl = head?.firstElementChild;
  const search = head?.querySelector('button:has(kbd)');
  const tree = column?.querySelector('[data-duxt-sidebar-tree]');
  const where = `  ${location.pathname} at ${innerWidth}px (wide)`;
  if (!column || !header || !firstControl || !search || !tree)
    return [`${where}: missing the header, sidebar controls or sidebar tree.`];

  const columnBox = column.getBoundingClientRect();
  const searchBox = search.getBoundingClientRect();
  const treeBox = tree.getBoundingClientRect();
  const divider = parseFloat(getComputedStyle(column).borderInlineEndWidth);
  const line = parseFloat(getComputedStyle(tree).borderBlockStartWidth);
  const failures: string[] = [];
  if (!divider || !line)
    failures.push(
      `${where}: missing the sidebar divider or the line below search.`
    );

  const measurements = [
    [
      'gap above the first sidebar control',
      firstControl.getBoundingClientRect().top -
        header.getBoundingClientRect().bottom,
      16
    ],
    ['gap from the left edge to search', searchBox.left, 16],
    [
      'gap from search to the inside of the divider',
      columnBox.right - divider - searchBox.right,
      16
    ],
    [
      'offset from search to the left end of the line',
      treeBox.left - searchBox.left,
      0
    ],
    [
      'offset from search to the right end of the line',
      treeBox.right - searchBox.right,
      0
    ]
  ] as const;
  for (const [label, actual, expected] of measurements) {
    if (Math.abs(actual - expected) > 0.5)
      failures.push(
        `${where}: ${label} is ${actual}px (expected ${expected}px).`
      );
  }
  return failures;
}

/** Everything wrong with one page at one width, said in the reader's terms. */
function verdict(
  route: { path: string; why: string },
  width: string,
  measured: Measured
): string[] {
  const failures: string[] = [];

  if (measured.overflow > 0) {
    const culprits = measured.escaping.length
      ? measured.escaping
          .map(
            (element) =>
              `      <${element.tag} class="${element.classes}"> reaches ` +
              `${element.right}px${element.text ? ` — "${element.text}"` : ''}`
          )
          .join('\n')
      : '      nothing inside <main> escaped, so the width comes from the shell';

    failures.push(
      `  ${route.path} at ${width} scrolls sideways by ` +
        `${measured.overflow}px.\n    The container ends at ` +
        `${measured.viewport}px and these reach past it:\n${culprits}`
    );
  }

  if (measured.headingClipped > 0) {
    failures.push(
      `  ${route.path} at ${width} clips its own heading by ` +
        `${measured.headingClipped}px — "${measured.headingText}".\n    A ` +
        'title the reader cannot finish is not a fix for a row that is too ' +
        'wide; let the row wrap instead.'
    );
  }

  if (measured.controlOutside > 0) {
    failures.push(
      `  ${route.path} at ${width} leaves the copy control ` +
        `${measured.controlOutside}px outside the viewport.\n    It is either ` +
        'unreachable or it is what makes the page scroll.'
    );
  }

  return failures;
}

const url = (route: string, query = '', port = PORT) =>
  `http://localhost:${port}${route}${query ? `?${query}` : ''}`;

/** A written page with a sidebar and contents, for the layout's own shape. */
const SHAPE_ROUTE = '/checkout/sources/sources';

/**
 * Where the columns sit on a wide screen (#200). In the wide layout the sidebar
 * touches the left edge, the contents the right one, and the text keeps its
 * reading width; at `90rem` all three stay inside one centred block.
 */
async function shape(
  browser: Browser,
  width: number,
  container: 'wide' | 'centred'
): Promise<string[]> {
  const context = await browser.newContext({
    viewport: { width, height: 900 }
  });
  const page = await context.newPage();
  try {
    await openForLayout(
      page,
      url(SHAPE_ROUTE, container === 'centred' ? 'fixture-container=90rem' : '')
    );
    const box = await page.evaluate(() => {
      const rect = (selector: string) => {
        const element = document.querySelector(selector);
        if (!element) return undefined;
        const { left, right, width } = element.getBoundingClientRect();
        return { left, right, width };
      };
      return {
        sidebar: rect('[data-duxt-sidebar-column]'),
        text: rect('[data-duxt-page-columns] > article'),
        contents: rect('[data-duxt-page-columns] > :last-child'),
        viewport: document.documentElement.clientWidth,
        divider: getComputedStyle(
          document.querySelector('[data-duxt-sidebar-column]') ?? document.body
        ).borderInlineEndWidth
      };
    });
    const where = `  ${SHAPE_ROUTE} at ${width}px (${container})`;
    if (!box.sidebar || !box.text || !box.contents)
      return [`${where} draws no sidebar, text or contents column to measure.`];
    const failures: string[] = [];
    const block = 90 * 16;
    if (container === 'wide') {
      if (box.sidebar.left > 48)
        failures.push(
          `${where}: the sidebar starts ${box.sidebar.left}px in, not at the left edge.`
        );
      if (box.contents.right < box.viewport - 48)
        failures.push(
          `${where}: the contents end ${box.viewport - box.contents.right}px short of the right edge.`
        );
      if (box.divider === '0px')
        failures.push(`${where}: the sidebar draws no divider.`);
    } else {
      const span = box.contents.right - box.sidebar.left;
      if (span > block)
        failures.push(
          `${where}: the columns span ${span}px, past the ${block}px block.`
        );
      if (Math.abs(box.sidebar.left - (box.viewport - box.contents.right)) > 48)
        failures.push(`${where}: the block is not centred.`);
    }
    if (box.text.width > 48 * 16 + 1)
      failures.push(
        `${where}: the text runs ${box.text.width}px wide, past its reading width.`
      );
    return failures;
  } finally {
    await context.close();
  }
}

async function checkEditionSwitcher(
  switcher: Locator,
  where: string
): Promise<string[]> {
  if (!(await switcher.isVisible()))
    return [`${where}: the edition switcher is missing.`];

  const failures: string[] = [];
  const explanation = switcher.getByText(
    'This page is missing in Go and Rust. The closest page opens instead.',
    { exact: true }
  );
  if (
    !(await explanation.isVisible()) ||
    ((await explanation.boundingBox())?.height ?? 0) <= 1
  )
    failures.push(`${where}: the fallback explanation must be visible.`);

  const expected = ['PHP', 'Go', 'Rust'];
  const labels = await switcher.getByRole('link').evaluateAll((links) =>
    links.map((link) => {
      const label = link.querySelector('span');
      const segment = link.getBoundingClientRect();
      const box = label?.getBoundingClientRect();
      const range = document.createRange();
      if (label) range.selectNodeContents(label);
      const lines = [...range.getClientRects()];
      return {
        text: label?.textContent?.trim(),
        top: segment.top,
        lines: lines.length,
        fits:
          box &&
          lines.every(
            (line) =>
              line.width > 0 &&
              line.left >= Math.max(segment.left, box.left) - 0.5 &&
              line.right <= Math.min(segment.right, box.right) + 0.5
          )
      };
    })
  );
  if (
    labels.length !== expected.length ||
    labels.some(({ text }, i) => text !== expected[i])
  )
    return [
      ...failures,
      `${where}: the switcher must show ${expected.join(', ')} in order.`
    ];

  for (const { text, top, lines, fits } of labels) {
    if (lines !== 1 || !fits)
      failures.push(
        `${where}: ${text} must fit on one line (measured ${lines}).`
      );
    if (top !== labels[0]!.top)
      failures.push(`${where}: ${text} is outside the segmented row.`);
  }
  return failures;
}

/**
 * Below `lg` the switcher is in the mobile sheet's scope level, where the
 * sweep above never looks: open it and measure it (#194).
 */
async function editionSheet(
  browser: Browser,
  width: number
): Promise<string[]> {
  const context = await browser.newContext({
    viewport: { width, height: 900 }
  });
  const page = await context.newPage();
  const where = `  ${EDITION_ROUTE} at ${width}px with the sheet open`;
  try {
    await openForLayout(page, url(EDITION_ROUTE));
    // The switcher sits in the reader's scope with the version (#197), where
    // the sheet opens on a page that has one.
    await page
      .getByRole('button', { name: 'Open navigation', exact: true })
      .click();
    const sheet = page.locator(SHEET);
    const switcher = sheet.locator('[data-duxt-edition-switch]');
    await switcher.waitFor();
    const failures = await checkEditionSwitcher(switcher, where);
    const measured = await sheet.evaluate((element) => {
      const nav = element.querySelector('[data-duxt-edition-switch]')!;
      const de = document.documentElement;
      return {
        document: de.scrollWidth - de.clientWidth,
        sheet: element.scrollWidth - element.clientWidth,
        switcher: nav.scrollWidth - nav.clientWidth,
        right: nav.getBoundingClientRect().right - de.clientWidth
      };
    });
    for (const [part, value] of Object.entries(measured)) {
      if (value > 0.5)
        failures.push(
          `${where}: the ${part} overflows by ${Math.round(value)}px.`
        );
    }
    return failures;
  } catch (error) {
    return [`${where} could not be measured: ${String(error)}`];
  } finally {
    await context.close();
  }
}

/**
 * The tool comparison on a phone: its products do not fit, so they scroll
 * inside the table, and a feature's name stays where it was while they do.
 */
async function toolsTable(browser: Browser, width: number): Promise<string[]> {
  const context = await browser.newContext({
    viewport: { width, height: 900 }
  });
  const page = await context.newPage();
  const where = `  ${TOOLS_ROUTE} at ${width}px`;
  try {
    await openForLayout(page, url(TOOLS_ROUTE, '', demoPort));
    const scroller = page.locator('[data-duxt-comparison] [role=group]');
    const tables = await scroller.count();
    if (tables !== 1)
      return [`${where} draws ${tables} comparison tables, not one.`];
    const feature = scroller.locator('tbody th[scope=row]').first();
    const last = scroller.locator('thead th').last();
    const before = await feature.boundingBox();
    const room = await scroller.evaluate(
      (element) => element.scrollWidth - element.clientWidth
    );
    const scrolled = await scroller.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
      return element.scrollLeft;
    });
    const after = await feature.boundingBox();
    const product = await last.boundingBox();
    if (!before || !after || !product)
      return [`${where}: the table has no feature or product to measure.`];
    const failures: string[] = [];
    if (room <= 0 || scrolled <= 0)
      failures.push(
        `${where}: the products do not scroll inside the table ` +
          `(${room}px of room, scrolled ${scrolled}px).`
      );
    if (Math.abs(after.x - before.x) > 0.5 || after.x < 0)
      failures.push(
        `${where}: the feature names moved from ${before.x}px to ` +
          `${after.x}px while the products scrolled.`
      );
    if (product.x + product.width > width + 0.5)
      failures.push(
        `${where}: the last product ends at ${product.x + product.width}px ` +
          'with the table scrolled to its end, outside the screen.'
      );
    return failures;
  } catch (error) {
    return [`${where} could not be measured: ${String(error)}`];
  } finally {
    await context.close();
  }
}

/**
 * The phone's own controls, open (#197): the outline the header opens as a
 * sidebar, the menu sheet it opens on the reader's scope, and the try-it
 * drawer on an OpenAPI and a Bruno page. A control the sweep above only ever
 * sees closed is a width nothing measures.
 */
async function mobile(browser: Browser, width: number): Promise<string[]> {
  const context = await browser.newContext({
    viewport: { width, height: 900 }
  });
  const page = await context.newPage();
  const failures: string[] = [];
  const at = (path: string, what: string) => `  ${path} at ${width}px ${what}`;

  // Neither the document nor the open layer scrolls sideways.
  async function wide(layer: string) {
    return page.evaluate((selector) => {
      const de = document.documentElement;
      const element = document.querySelector(selector);
      return {
        document: de.scrollWidth - de.clientWidth,
        layer: element ? element.scrollWidth - element.clientWidth : -1,
        right: element
          ? element.getBoundingClientRect().right - de.clientWidth
          : 0
      };
    }, layer);
  }

  // Waits out the open animation of a layer, so it is measured where it rests.
  async function settled(layer: Locator) {
    await layer.evaluate((element) =>
      Promise.all(
        element.getAnimations({ subtree: true }).map((run) => run.finished)
      )
    );
  }

  async function expectFits(path: string, what: string, layer: string) {
    const measured = await wide(layer);
    if (measured.layer < 0) failures.push(at(path, `draws no ${what}.`));
    else if (
      measured.document > 0 ||
      measured.layer > 0 ||
      measured.right > 0.5
    )
      failures.push(
        at(
          path,
          `with the ${what} open scrolls sideways (document ${measured.document}px, ` +
            `${what} ${measured.layer}px, past the edge ${Math.round(measured.right)}px).`
        )
      );
  }

  try {
    const doc = '/getting-started/installation';
    await openForLayout(page, url(doc));
    // The outline opens from the header as a sidebar of its own, at the end
    // side, and marks the heading being read.
    const trigger = page.locator('[data-duxt-outline-trigger]');
    const outline = page.locator(`${SHEET}:has(nav)`);
    if (!(await trigger.isVisible()))
      failures.push(at(doc, 'shows no outline button.'));
    else {
      await trigger.click();
      await outline.waitFor();
      // The sheet slides in from the end side; measured mid-slide it sits
      // past the edge by however far it still has to travel.
      await settled(outline);
      await expectFits(doc, 'outline sidebar', SHEET);
      const opened = await outline.evaluate((element) => {
        const items = [
          ...element.querySelectorAll<HTMLAnchorElement>('nav a[href^="#"]')
        ];
        const last = items.at(-1);
        return {
          id: last?.hash.slice(1) ?? '',
          text: last?.textContent?.trim() ?? '',
          count: items.length
        };
      });
      await page.keyboard.press('Escape');
      await outline.waitFor({ state: 'detached' });
      if (opened.count < 2)
        failures.push(at(doc, 'lists fewer than two headings to follow.'));
      else {
        await page.evaluate((id) => {
          document.getElementById(id)?.scrollIntoView({ block: 'start' });
        }, opened.id);
        await trigger.click();
        const followed = await page
          .waitForFunction(
            ({ sheet, text }) =>
              document
                .querySelector(`${sheet} nav a[aria-current="location"]`)
                ?.textContent?.trim() === text,
            { sheet: SHEET, text: opened.text },
            { timeout: 3_000 }
          )
          .then(() => true)
          .catch(() => false);
        if (!followed)
          failures.push(
            at(
              doc,
              `does not mark "${opened.text}" in the outline once it is read.`
            )
          );
        await page.keyboard.press('Escape');
        await outline.waitFor({ state: 'detached' });
      }
    }
    await page
      .getByRole('button', { name: 'Open navigation', exact: true })
      .click();
    await page.locator('[data-duxt-sheet-scope]').waitFor();
    await expectFits(doc, 'scope sheet', SHEET);
    // #221: the version picker in the sheet is one line, the height of
    // the search field (`h-8`) beside the sidebar's on a wide screen.
    const picker = await page
      .locator('[data-duxt-sheet-scope] [data-duxt-version-trigger]')
      .evaluate((element) => element.getBoundingClientRect().height)
      .catch(() => undefined);
    if (picker !== 32)
      failures.push(
        at(doc, `draws the sheet's version picker ${picker}px tall, not 32px.`)
      );
    // A caption is free text where a consumer configures `versions`, so
    // give the one on screen a long one: the version number keeps a width,
    // and the chevron stays inside the button (review of #221).
    // `/docs/v2.x` is deprecated, so its picker carries a caption to
    // lengthen; the current version of the docs has none.
    await page.keyboard.press('Escape');
    const captioned = '/docs/v2.x';
    await openForLayout(page, url(captioned, '', demoPort));
    await page
      .getByRole('button', { name: 'Open navigation', exact: true })
      .click();
    await page.locator('[data-duxt-sheet-scope]').waitFor();
    const fit = await page
      .locator('[data-duxt-sheet-scope] [data-duxt-version-trigger]')
      .evaluate((button) => {
        const caption = button.querySelector(
          '[data-duxt-version-caption] span'
        );
        if (caption)
          caption.textContent =
            'Security fixes only until the end of the maintenance window';
        const box = button.getBoundingClientRect();
        const part = (selector: string) =>
          button.querySelector(selector)?.getBoundingClientRect();
        const label = part('[data-duxt-version-label]');
        const chevron = part('[data-duxt-version-chevron]');
        return {
          caption: !!caption,
          height: box.height,
          label: label?.width ?? 0,
          chevron: chevron ? chevron.right - box.right : Infinity
        };
      })
      .catch(() => undefined);
    if (!fit?.caption || fit.height !== 32 || fit.label < 16 || fit.chevron > 0)
      failures.push(
        at(
          captioned,
          `does not keep a long version caption inside the picker: ${JSON.stringify(fit)}.`
        )
      );
    await page.keyboard.press('Escape');

    // On an edition page the scope names the edition (review of #212).
    const edition = '/php/install';
    await openForLayout(page, url(edition));
    await page
      .getByRole('button', { name: 'Open navigation', exact: true })
      .click();
    // The sheet names the scope as its level's title in `picker` mode; in
    // `groups` mode it opens on the tree, where the edition switch says it.
    const sheet = page.locator(SHEET);
    await sheet.waitFor();
    const named = sheet
      .locator('[data-duxt-sheet-level-title]')
      .or(sheet.locator('[data-duxt-edition-switch] [aria-current="page"]'));
    const scope = ((await named.first().textContent()) ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    // The edition first; the version after it is whatever `DuxtVersion` shows.
    if (scope !== 'PHP' && !scope.startsWith('PHP · '))
      failures.push(
        at(edition, `names its scope "${scope}", not the edition "PHP" first.`)
      );
    await page.keyboard.press('Escape');

    // The landing page has no outline to open and shows no button for one.
    await openForLayout(page, url('/'));
    if (await page.locator('[data-duxt-outline-trigger]').isVisible())
      failures.push(at('/', 'shows an outline button on the landing page.'));

    for (const path of ['/openapi/demo/echoconsignment', '/bruno/ping']) {
      await openForLayout(page, url(path, '', demoPort));
      await expectFits(path, 'try-it bar', '[data-duxt-try-it-bar]');
      await page
        .locator('[data-duxt-try-it-bar]')
        .getByRole('button', { name: 'Try it' })
        .click();
      await page.locator('[data-duxt-try-it-drawer]').waitFor();
      await expectFits(path, 'try-it drawer', '[data-duxt-try-it-drawer]');
      for (const tab of ['Response', 'cURL']) {
        await page
          .locator('[data-duxt-try-it-drawer]')
          .getByRole('tab', { name: tab })
          .click();
        await expectFits(
          path,
          `try-it drawer's ${tab} tab`,
          '[data-duxt-try-it-drawer]'
        );
      }
    }
  } catch (error) {
    failures.push(
      at('(mobile controls)', `could not be measured: ${String(error)}`)
    );
  } finally {
    await context.close();
  }
  return failures;
}

await main();
