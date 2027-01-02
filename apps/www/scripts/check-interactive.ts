import { checkWikiFixtures, WIKI_ROUTES } from './wiki-fixture.ts';
import { WIKI_DEMO_ROUTES } from './wiki-demo.ts';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { chromium, type Browser, type Page } from 'playwright-core';
import { browserPath, missingBrowser, hydrated } from './browser.ts';
import { startBuiltServer } from './built-server.ts';
import { checkAttributionTop } from './attribution-top.ts';
import {
  checkConsent,
  checkConsentGerman,
  checkConsentPreviews,
  checkConsentSignals,
  checkConsentVideos
} from './consent.ts';
import { limitContexts } from './context-limit.ts';
import { checkComparisonLayout } from './comparison-layout.ts';
import { checkCopyPage } from './copy-page.ts';
import { checkCreatePage } from './create-page.ts';
import { checkDecisionLog } from './decision-log.ts';
import { checkDemoFocus } from './demo-focus.ts';
import { checkDemoHeader } from './demo-header.ts';
import { checkDemoMegaImages } from './demo-mega-images.ts';
import { checkDemoMenu } from './demo-menu.ts';
import { checkDemoTheme } from './demo-theme.ts';
import { checkDemoTree } from './demo-tree.ts';
import { checkDocsPageInfo } from './docs-page-info.ts';
import { checkDocsStructure } from './docs-structure.ts';
import { checkHeaderVersion } from './header-version.ts';
import { checkIconBundle } from './icon-bundle.ts';
import { checkReleasePages } from './release-pages.ts';
import { checkSinceBadges } from './since-badges.ts';
import { checkPinnedNotice } from './pinned-notice.ts';
import { checkPostHog } from './posthog.ts';
import { checkMermaidViewer, checkMermaidWidths } from './mermaid-widths.ts';

const executablePath = browserPath();
if (!executablePath) throw new Error(missingBrowser('check:interactive'));
// The parts that read the demo alone. Their CI jobs wait for no other build.
const DEMO_PARTS = ['sidebar', 'focus', 'header', 'menu'];
const part = process.env.CI_CHECK_PART;
const origin = 'http://127.0.0.1:3137';
const demoOrigin = 'http://127.0.0.1:3141';
const server = DEMO_PARTS.includes(part ?? '')
  ? undefined
  : startBuiltServer({
      port: 3137,
      origin,
      env: { NUXT_PUBLIC_CREATE_DEMO_ORIGIN: demoOrigin }
    });
const demoServer = startBuiltServer({
  port: 3141,
  origin: demoOrigin,
  env: { NUXT_PUBLIC_CREATE_EDITOR_ORIGIN: origin },
  app: 'demo'
});
const devCi =
  process.env.GITHUB_ACTIONS === 'true' &&
  process.env.GITHUB_WORKFLOW === 'CI' &&
  process.env.DUXT_DOCS_RELEASES === 'few';
const docsPort = 3140;
const docsOrigin = devCi ? `http://127.0.0.1:${docsPort}` : origin;
// Rendering the checkout's pages for five languages can use its own CPU.
const docsServer =
  devCi && server
    ? startBuiltServer({ port: docsPort, origin: docsOrigin })
    : undefined;
// Each context loads about 200 files of its own. On a runner with four CPUs more
// contexts at once load no more pages per second, they only take longer each.
const INTERFACE_CONTEXTS = 4;
let browser: Browser | undefined;
let mode: 'large' | 'stall' = 'large';
let disconnected = 0;
let requests = 0;
// The test server observes a request or a closed stream asynchronously, after
// the page has already redrawn, so a counter is polled rather than read once.
/**
 * Where the layer's version is visible (#239): at a sidebar column's foot,
 * in the footer, or — wrongly — in both.
 */
async function versionPlacement(page: Page) {
  return page.evaluate(() => {
    const names = (element: Element) =>
      /duxt\s+v\d/.test(element.textContent ?? '');
    const visible = (selector: string) =>
      [...document.querySelectorAll(selector)].filter(
        (element) => element.checkVisibility() && names(element)
      ).length;
    return {
      foot: visible('[data-duxt-sidebar-column] [data-duxt-sidebar-foot]'),
      footer: visible('footer a')
    };
  });
}
/** Collects what Vue logs about hydration. Call it before opening the page. */
function hydrationMessages(page: Page) {
  const messages: string[] = [];
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) messages.push(message.text());
  });
  return messages;
}
async function eventually(condition: () => boolean) {
  const deadline = Date.now() + 5000;
  while (!condition() && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 20));
  return condition();
}
const api = createServer((request, response) => {
  response.setHeader('access-control-allow-origin', '*');
  response.setHeader(
    'access-control-allow-headers',
    'content-type, authorization'
  );
  if (request.method === 'OPTIONS') {
    response.end();
    return;
  }
  requests++;
  response.setHeader('content-type', 'application/json');
  if (mode === 'large') {
    response.end('x'.repeat(1024 * 1024 + 100));
    return;
  }
  response.write('{"pending":');
  response.once('close', () => disconnected++);
});
try {
  browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
  await new Promise<void>((resolve, reject) => {
    api.once('error', reject);
    api.listen(0, '127.0.0.1', resolve);
  });
  const address = api.address();
  assert.ok(address && typeof address !== 'string');
  const apiOrigin = `http://127.0.0.1:${address.port}`;
  await Promise.all([server?.ready(), docsServer?.ready(), demoServer.ready()]);
  const activeBrowser = browser;
  const groups = new Map([
    [
      'navigation',
      () =>
        timed({
          navigation: () => navigation(activeBrowser),
          sidebarHead: () => sidebarHead(activeBrowser),
          sidebarModes: () => sidebarModes(activeBrowser),
          checkVersionNotice: () => checkVersionNotice(activeBrowser)
        })
    ],
    [
      'sidebar',
      () =>
        timed({
          demoSidebar: () => demoSidebar(activeBrowser),
          checkDemoNavigation: () => checkDemoNavigation(activeBrowser)
        })
    ],
    ['wiki', () => wikiNavigation(activeBrowser)],
    [
      'documentation',
      () => timed(documentationChecks(activeBrowser, docsOrigin))
    ],
    [
      'structure',
      async () => {
        const page = await activeBrowser.newPage({
          viewport: { width: 1280, height: 800 }
        });
        await checkDocsStructure(page, docsOrigin);
        await page.close();
      }
    ],
    ['components', () => components(activeBrowser, apiOrigin)],
    ...interfaceParts(limitContexts(activeBrowser, INTERFACE_CONTEXTS))
  ]);
  if (part) {
    const run = groups.get(part);
    assert.ok(run, 'Unknown interactive part');
    await run();
  } else {
    await Promise.all([...groups.values()].map((run) => run()));
  }
} catch (error) {
  for (const builtServer of [server, docsServer, demoServer]) {
    const stderr = builtServer?.stderr().trim();
    if (stderr) console.error(stderr.slice(-4000));
  }
  throw error;
} finally {
  try {
    await browser?.close();
  } finally {
    await Promise.all([server?.stop(), docsServer?.stop(), demoServer.stop()]);
    api.closeAllConnections();
    await new Promise<void>((resolve) => api.close(() => resolve()));
  }
}

type Checks = Record<string, () => Promise<unknown>>;

/**
 * The interface checks, one job in CI for each part. A new one goes into the
 * part whose reported times add up to the least, and into one of `DEMO_PARTS`
 * where it reads the demo alone.
 */
function interfaceParts(browser: Browser) {
  const parts: Record<string, Checks> = {
    landing: {
      checkLanding: () => checkLanding(browser),
      checkDemoLanding: () => checkDemoLanding(browser),
      checkLandingTabGroup: () => checkLandingTabGroup(browser),
      checkLandingShowcase: () => checkLandingShowcase(browser),
      checkComparisonLayout: () => checkComparisonLayout(browser, origin),
      checkDemoNotice: () => checkDemoNotice(browser),
      checkIconBundle: () => checkIconBundle(browser, origin),
      checkAttributionTop: () => checkAttributionTop(browser, origin),
      checkShortcutOverlay: () => checkShortcutOverlay(browser, origin)
    },
    consent: {
      checkConsentVideos: () => checkConsentVideos(browser, origin),
      checkConsentPreviews: () => checkConsentPreviews(browser, origin),
      checkConsentGerman: () => checkConsentGerman(browser, origin),
      checkConsentSignals: () => checkConsentSignals(browser, origin),
      checkPostHog: () => checkPostHog(browser, origin)
    },
    create: {
      checkCreatePage: () => checkCreatePage(browser, origin, demoOrigin),
      checkConsent: () => checkConsent(browser, origin)
    },
    focus: {
      checkDemoFocus: () => checkDemoFocus(browser, demoOrigin),
      checkDemoPayloads: () => checkDemoPayloads(),
      checkPinnedNotice: () => checkPinnedNotice(browser, demoOrigin),
      checkDemoTheme: () => checkDemoTheme(browser, demoOrigin),
      checkDemoTree: () => checkDemoTree(browser, demoOrigin)
    },
    header: {
      checkDemoHeader: () => checkDemoHeader(browser, demoOrigin),
      checkDemoMegaImages: () => checkDemoMegaImages(browser, demoOrigin)
    },
    menu: {
      checkDemoMenu: () => checkDemoMenu(browser, demoOrigin)
    }
  };
  return Object.entries(parts).map(
    ([part, checks]) => [part, () => timed(checks)] as const
  );
}

/** Runs the checks side by side and reports how long each one took. */
async function timed(checks: Checks) {
  await Promise.all(
    Object.entries(checks).map(async ([name, check]) => {
      const start = performance.now();
      await check();
      const seconds = (performance.now() - start) / 1000;
      console.log(`${name}: ${seconds.toFixed(1)} s`);
    })
  );
}

async function checkLandingShowcase(browser: Browser) {
  const page = await browser.newPage();
  try {
    await page.goto(`${origin}/de-DE`);
    await hydrated(page);
    const strip = page.getByRole('region', { name: 'Mit duxt gebaut' });
    assert.ok(
      await strip.evaluate((gallery) => {
        const features = document.getElementById('duxt-features');
        if (!features) return false;
        return Boolean(
          features.compareDocumentPosition(gallery) &
          Node.DOCUMENT_POSITION_FOLLOWING
        );
      }),
      'The gallery follows the feature grid in reading order'
    );
    const cards = strip.locator('a.showcase-site');
    await cards.first().waitFor();
    const shown = await cards.evaluateAll((links) =>
      links.map((link) => ({
        href: link.getAttribute('href'),
        preview: link.querySelector('img')?.getAttribute('src'),
        copy: link.textContent?.trim()
      }))
    );
    assert.equal(shown.length, 4, 'The strip shows four published sites');
    for (const [width, columns] of [
      [390, 1],
      [768, 2],
      [1440, 4]
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      const firstRow = await cards.evaluateAll((links) => {
        const tops = links.map((link) => link.getBoundingClientRect().top);
        return tops.filter((top) => top === tops[0]).length;
      });
      assert.equal(firstRow, columns, `Showcase columns at ${width}px`);
    }
    assert.ok(
      shown.every(({ preview }) => preview),
      'Each site has a capture'
    );

    await strip.getByRole('link', { name: 'Zur Showcase-Übersicht' }).click();
    await page.waitForURL(`${origin}/de-DE/showcase`);
    const galleryCards = page.locator('a.showcase-site');
    await galleryCards.nth(3).waitFor();
    const newest = await galleryCards.evaluateAll((links) =>
      links.slice(0, 4).map((link) => ({
        href: link.getAttribute('href'),
        preview: link.querySelector('img')?.getAttribute('src'),
        copy: link.textContent?.trim()
      }))
    );
    assert.deepEqual(
      shown,
      newest,
      'The strip uses the newest gallery cards with their localized metadata'
    );
  } finally {
    await page.close();
  }
}

async function checkDemoNotice(browser: Browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }
  });
  try {
    const page = await context.newPage();
    const noticeText = 'Das ist die duxt-Demo mit erfundenen Inhalten.';
    const expectNotice = async (target: Page) => {
      const notice = target.getByRole('status').filter({ hasText: noticeText });
      await notice.waitFor();
      assert.equal(await notice.count(), 1);
      assert.equal(
        await notice
          .getByRole('link', { name: 'duxt.app besuchen' })
          .getAttribute('href'),
        'https://duxt.app'
      );
      assert.equal(await notice.getByRole('button').count(), 0);
    };

    await page.goto(`${demoOrigin}/de-DE`);
    await hydrated(page);
    await expectNotice(page);
    const preview = page.locator(
      '[aria-labelledby="duxt-demo"] [data-duxt-window]'
    );
    await preview.scrollIntoViewIfNeeded();
    const frame = await (
      await preview.locator('iframe').elementHandle()
    ).contentFrame();
    assert.ok(frame, 'The demo docs iframe loads');
    await frame.waitForURL(
      (url) =>
        url.origin === demoOrigin && /^\/de-DE\/docs(?:\/|$)/.test(url.pathname)
    );
    await hydrated(frame);
    await frame.locator('main h1').waitFor();
    assert.equal(
      await frame.getByRole('status').filter({ hasText: noticeText }).count(),
      0,
      'The hydrated demo preview does not show the demo notice'
    );
    assert.equal(
      await frame
        .locator('header')
        .first()
        .evaluate((element) => element.getBoundingClientRect().top),
      0,
      'The hidden notice leaves no gap above the header of the preview'
    );

    const standalone = await context.newPage();
    await standalone.goto(frame.url());
    await hydrated(standalone);
    await expectNotice(standalone);
  } finally {
    await context.close();
  }
}

async function checkDemoLanding(browser: Browser) {
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [412, 800]
  ] as const) {
    for (const [path, docsAction, tagline, features] of [
      [
        '/',
        'Read the docs',
        /^See how duxt turns Markdown/,
        'Explore the demo'
      ],
      ['/de-DE', 'Dokumentation lesen', /^Erlebe, wie duxt/, 'Demo erkunden']
    ] as const) {
      const page = await browser.newPage({
        viewport: { width, height },
        locale: 'en-GB'
      });
      const label = `Demo landing ${path} at ${width} × ${height}`;
      const mismatches = hydrationMessages(page);
      try {
        const response = await page.goto(demoOrigin + path, {
          waitUntil: 'domcontentloaded'
        });
        assert.equal(response?.status(), 200, label);
        assert.equal(
          JSDOM.fragment(await response!.text())
            .querySelector('[data-duxt-window] span.truncate')
            ?.textContent?.trim(),
          `${demoOrigin}${path === '/' ? '' : path}/docs`,
          `${label}: the served preview names the request's origin`
        );
        await hydrated(page);
        assert.deepEqual(mismatches, [], `${label} hydrates cleanly`);
        await page.evaluate(() => document.fonts.ready.then(() => undefined));

        const main = page.getByRole('main');
        const title = main.getByRole('heading', {
          name: 'duxt demo',
          exact: true
        });
        const preview = main.locator('[data-duxt-window]');
        const toolbarAction = preview.getByRole('link');
        const framedDocs = preview.frameLocator('iframe').getByRole('main');
        const docsHeading = framedDocs.getByRole('heading', {
          name: 'Overview',
          exact: true
        });
        await docsHeading.waitFor();

        const notice = page.getByRole('link', {
          name: path === '/' ? 'Visit duxt.app' : 'duxt.app besuchen'
        });
        const action = main.getByRole('link', {
          name: docsAction,
          exact: true
        });
        for (const element of [
          notice,
          title,
          main.getByText(tagline),
          action,
          toolbarAction
        ]) {
          const box = await element.boundingBox();
          assert.ok(
            box &&
              box.x >= 0 &&
              box.x + box.width <= width &&
              box.y >= 0 &&
              box.y + box.height <= height,
            `${label}: ${await element.textContent()} fits on the first screen`
          );
        }
        const docsPath = path === '/' ? '/docs' : `${path}/docs`;
        assert.equal(await action.getAttribute('href'), docsPath, label);
        assert.equal(await toolbarAction.getAttribute('href'), docsPath, label);
        assert.equal(await page.evaluate(() => window.scrollY), 0, label);
        assert.ok(
          await page.evaluate(
            () =>
              document.documentElement.scrollWidth <=
              document.documentElement.clientWidth
          ),
          `${label}: the page fits horizontally`
        );

        if (width > 412) {
          const heading = await title.boundingBox();
          const header = await page.getByRole('banner').boundingBox();
          assert.ok(
            heading && header,
            `${label}: title and header are present`
          );
          const gap = heading.y - header.y - header.height;
          assert.ok(
            gap >= 0 && gap <= 80,
            `${label}: the title starts within 80px of the header (gap ${gap}px)`
          );

          const intro = framedDocs.getByText(
            /^Explore an invented freight API/
          );
          await intro.waitFor();
          await framedDocs.evaluate(() =>
            document.fonts.ready.then(() => undefined)
          );
          for (const element of [docsHeading, intro]) {
            const box = await element.boundingBox();
            assert.ok(
              box && box.y >= 0 && box.y + box.height <= height,
              `${label}: ${await element.textContent()} is visible inside the preview (${JSON.stringify(box)})`
            );
          }
        }

        const links = await main
          .getByRole('region', { name: features })
          .getByRole('link')
          .evaluateAll((entries) =>
            entries.map((entry) =>
              new URL((entry as HTMLAnchorElement).href).pathname
                .split('/')
                .at(-1)
            )
          );
        assert.deepEqual(
          links,
          [
            'docs',
            'openapi',
            'bruno',
            'wiki',
            'changelog',
            'terraform',
            'showcase'
          ],
          label
        );
        console.log(
          `${label}: compact hero, live docs and ordered entry points passed.`
        );
      } finally {
        await page.close();
      }
    }
  }
}

async function checkLanding(browser: Browser) {
  for (const [width, expectedGap] of [
    [1440, 128],
    [412, 80]
  ] as const) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    try {
      const demoRequests: string[] = [];
      await page.route('https://demo.duxt.page/**', async (route) => {
        demoRequests.push(route.request().url());
        await route.abort();
      });
      await page.goto(`${origin}/`);
      await hydrated(page);
      const gaps = await page
        .locator('[data-duxt-landing]')
        .evaluate((grid) => {
          const footer = document.querySelector('#duxt-main + footer')!;
          const sections = [...grid.children, footer].map((element) =>
            element.getBoundingClientRect()
          );
          return sections
            .slice(1)
            .map((section, index) =>
              Math.round(section.top - sections[index]!.bottom)
            );
        });
      assert.deepEqual(
        [...new Set(gaps)],
        [expectedGap],
        `One gap between landing sections and into the footer at ${width}px`
      );
      const preview = page.locator(
        '[aria-labelledby="duxt-demo"] [data-duxt-window]'
      );
      await preview.scrollIntoViewIfNeeded();
      await preview
        .frameLocator('iframe[title="Guide"]')
        .locator('main h1')
        .waitFor();
      assert.equal(await preview.locator('[role="tablist"]').count(), 0);
      const setup = page.getByRole('region', {
        name: 'One line, and the folder is a site'
      });
      const sources = page.getByRole('region', {
        name: 'Several repositories, several versions, one list'
      });
      const deploy = page.getByRole('region', {
        name: 'The same docs on a static host or a server'
      });
      const reference = page.getByRole('region', {
        name: 'Reference from the artefacts you already ship'
      });
      const apiTitle = 'A client that sends the real request';
      const api = page.getByRole('region', { name: apiTitle });
      const samples = page.getByRole('heading', {
        name: 'The same request, in your own language',
        level: 3
      });
      const machine = page.getByRole('region', {
        name: 'Written for the model reading it too'
      });
      const rows: { top: number; bottom: number }[] = [];
      for (const [heading, desktopLayout] of [
        [setup.getByRole('heading', { level: 2 }), 'prose left'],
        [sources.getByRole('heading', { level: 2 }), 'prose right'],
        [deploy.getByRole('heading', { level: 2 }), 'prose left'],
        [reference.getByRole('heading', { level: 2 }), 'prose right'],
        [api.getByRole('heading', { name: apiTitle, level: 2 }), 'prose left'],
        [samples, 'prose right'],
        [machine.getByRole('heading', { level: 2 }), 'prose left']
      ] as const) {
        const row = await heading.evaluate((element) => {
          const grid = element.closest('[class~="lg:grid-cols-2"]')!;
          const { top, bottom } = grid.getBoundingClientRect();
          const [prose, demo] = [...grid.children].map((element) =>
            element.getBoundingClientRect()
          );
          let layout: string | undefined;
          if (prose!.right <= demo!.left) layout = 'prose left';
          else if (demo!.right <= prose!.left) layout = 'prose right';
          else if (prose!.bottom <= demo!.top) layout = 'prose above';
          return {
            layout,
            top: top + window.scrollY,
            bottom: bottom + window.scrollY,
            title: element.textContent
          };
        });
        assert.equal(
          row.layout,
          width < 1024 ? 'prose above' : desktopLayout,
          `Unexpected column order for “${row.title}” at ${width}px`
        );
        rows.push(row);
      }
      assert.deepEqual(
        rows
          .slice(1)
          .map(({ top }, index) => Math.round(top - rows[index]!.bottom)),
        Array(6).fill(expectedGap),
        `Showcase bands are in order with equal gaps at ${width}px`
      );
      await setup.getByRole('tab', { name: 'app/app.config.ts' }).click();
      await setup
        .getByRole('tabpanel')
        .filter({ hasText: 'sources:' })
        .waitFor();
      await sources.getByText('app/app.config.ts', { exact: true }).waitFor();
      assert.equal(
        await sources.locator('[data-duxt-version-trigger]').count(),
        0
      );
      await sources.getByRole('tab', { name: 'routes' }).click();
      await sources
        .getByRole('tabpanel')
        .filter({ hasText: '/api/v1.4.0/guides/retries' })
        .waitFor();

      await reference.getByRole('tab', { name: 'list-widgets.bru' }).click();
      await reference
        .getByRole('tabpanel')
        .filter({ hasText: 'List widgets' })
        .waitFor();
      assert.equal(
        await api
          .getByRole('link', { name: 'Open the echo reference' })
          .getAttribute('href'),
        'https://demo.duxt.page/openapi/demo/echoconsignment'
      );
      const echoUrl = `${origin}/api/landing/echo`;
      const sample = api
        .locator('[class~="lg:grid-cols-2"]')
        .filter({ has: samples })
        .getByRole('tabpanel')
        .locator('pre');
      await sample.waitFor();
      assert.ok(
        (await sample.innerText()).startsWith(`curl '${echoUrl}'`),
        'The initial cURL sample uses the absolute echo URL before any edit'
      );
      const response = page.waitForResponse(
        (response) => response.url() === echoUrl
      );
      await api.getByRole('button', { name: 'Send', exact: true }).click();
      const echo = await response;
      assert.equal(echo.status(), 201);
      assert.equal((await echo.json()).reference, 'HB-1042');

      await api.getByRole('textbox', { name: /reference/i }).fill('HB-2048');
      await sample.filter({ hasText: 'HB-2048' }).waitFor();
      await machine.scrollIntoViewIfNeeded();
      await machine
        .frameLocator('iframe[src="/llms.txt"]')
        .locator('pre')
        .filter({ hasText: '/getting-started/installation.md' })
        .waitFor();
      await machine
        .locator('iframe + [aria-hidden="true"]')
        .waitFor({ state: 'detached' });
      const features = page.getByRole('region', {
        name: 'What duxt brings to your docs'
      });
      await features.getByText('Features', { exact: true }).waitFor();
      assert.equal(await features.getByRole('link').count(), 8);
      assert.equal(
        await features.getByRole('heading', { level: 3 }).count(),
        8
      );

      assert.deepEqual(
        demoRequests,
        [],
        'The landing page makes no demo-site requests'
      );
      assert.equal(await page.locator('#duxt-closing').count(), 0);
      if (width < 1024) continue;

      const hero = page.locator('section').filter({
        has: page.getByRole('heading', { level: 1 })
      });
      const command = hero.getByRole('combobox', { name: 'Install with' });
      await command.click();
      await page.getByRole('option', { name: 'npm', exact: true }).click();
      assert.equal(await command.innerText(), 'npm');
      const start = await hero
        .getByRole('link', { name: 'Get started' })
        .getAttribute('href');
      assert.match(start ?? '', /\/getting-started\/installation$/);

      await page.goto(`${demoOrigin}/docs/v2.x/versions`);
      await hydrated(page);
      assert.equal(
        await page
          .locator('[data-duxt-version-trigger]')
          .filter({ visible: true })
          .getAttribute('aria-expanded'),
        'false',
        'The version menu starts closed outside the landing demo'
      );
    } finally {
      await page.close();
    }
  }
}

async function checkLandingTabGroup(browser: Browser) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 }
  });
  try {
    await page.goto(`${origin}/?fixture-landing=tabs`);
    await hydrated(page);
    const list = page.getByRole('tablist', { name: 'API showcase tabs' });
    const tabs = list.getByRole('tab');
    assert.deepEqual(await tabs.allInnerTexts(), [
      'Reference fixture',
      'Client fixture',
      'Samples fixture',
      'Machine fixture'
    ]);
    assert.equal(await tabs.first().getAttribute('aria-selected'), 'true');
    const reference = page.getByRole('tabpanel', { name: 'Reference fixture' });
    await reference
      .locator('pre')
      .filter({ hasText: 'openapi: 3.1.0' })
      .waitFor();
    await tabs.first().press('ArrowRight');
    const client = page.getByRole('tabpanel', { name: 'Client fixture' });
    await client.getByRole('textbox', { name: /reference/i }).fill('HB-2048');
    assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'true');
    await reference.waitFor({ state: 'hidden' });
    await tabs.nth(1).press('ArrowRight');
    const samples = page.getByRole('tabpanel', { name: 'Samples fixture' });
    await samples.locator('pre').filter({ hasText: 'HB-2048' }).waitFor();
    await client.waitFor({ state: 'hidden' });
    const extra = await samples.evaluate(
      (panel) =>
        panel.closest('section[aria-labelledby]')!.getBoundingClientRect()
          .bottom - panel.getBoundingClientRect().bottom
    );
    assert.ok(
      Math.abs(extra) < 1,
      'Only the active tab panel sets the group height'
    );
    await tabs.last().click();
    const machine = page.getByRole('tabpanel', { name: 'Machine fixture' });
    await machine
      .getByRole('heading', { name: 'Machine fixture' })
      .scrollIntoViewIfNeeded();
    await machine.locator('iframe[src="/llms.txt"]').waitFor();
    await samples.waitFor({ state: 'hidden' });
  } finally {
    await page.close();
  }
}

async function demoDocument(route: string) {
  const response = await fetch(`${demoOrigin}${route}`, {
    signal: AbortSignal.timeout(30_000)
  });
  assert.ok(response.ok, `${route} returned HTTP ${response.status}`);
  return JSDOM.fragment(await response.text());
}

async function checkDemoPayloads() {
  const wiki = await demoDocument('/wiki/lumen-harbour');
  const inlinePayload = wiki.querySelector('#__NUXT_DATA__')?.textContent;
  assert.ok(inlinePayload, 'The rendered wiki payload is missing');
  const wikiPayload = JSON.parse(inlinePayload) as unknown[];
  const root = wikiPayload[0];
  const payload = (
    Array.isArray(root) ? wikiPayload[root[1] as number] : root
  ) as { data: number };
  const dataRef = wikiPayload[payload.data];
  assert.ok(
    Array.isArray(dataRef) && dataRef[0] === 'ShallowReactive',
    'The rendered wiki payload lost its reactive data'
  );
  const data = wikiPayload[dataRef[1] as number] as Record<string, number>;
  const navigation = wikiPayload[data['duxt-navigation-docs_wiki-docs_wiki-']!];
  assert.ok(
    Array.isArray(navigation) && navigation.length,
    'The rendered wiki payload is missing its navigation'
  );

  for (const [route, expected] of [
    ['/fr-FR/bruno/ping', 'Accept: application/json'],
    ['/fr-FR/openapi/consignments/cancelconsignment', 'curl -X DELETE '],
    ['/fr-FR/openapi/demo/echoconsignment', 'Content-Type: application/json']
  ] as const) {
    const document = await demoDocument(route);
    const sample = document.querySelector(
      'div.duxt-code-body.duxt-code-body-sm > pre'
    )?.textContent;
    assert.ok(
      sample?.includes(expected),
      `The rendered request sample for ${route} is incorrect`
    );
  }
}

async function checkShortcutOverlay(browser: Browser, origin: string) {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await page.goto(`${origin}/getting-started/installation`);
    await hydrated(page);
    const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
    for (const width of [1440, 412]) {
      await page.setViewportSize({ width, height: 860 });
      await page.keyboard.press('?');
      await dialog.waitFor();
      assert.equal(
        await dialog.getAttribute('data-vaul-drawer-direction'),
        width === 412 ? 'bottom' : null,
        `Keyboard shortcuts use the responsive overlay at ${width}px`
      );
      if (width === 1440)
        assert.equal(await dialog.getAttribute('data-slot'), 'dialog-content');
      await dialog
        .getByText('Search the documentation', { exact: true })
        .waitFor();
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'detached' });
    }
  } finally {
    await context.close();
  }
}

async function checkWikiSearch(page: Page, placement: 'sidebar' | 'header') {
  const trigger = page.getByRole('button', { name: /^Search(?:$|\s)/ });
  assert.equal(await trigger.count(), 1, 'Wiki has one visible search trigger');
  const container = page.locator(
    placement === 'sidebar' ? '[data-wiki-sidebar-nav]' : 'header'
  );
  assert.equal(
    await container.getByRole('button', { name: /^Search(?:$|\s)/ }).count(),
    1,
    `Wiki search is in the ${placement}`
  );
  if (placement === 'sidebar') {
    const button = await trigger.boundingBox();
    const list = await container.locator('ul').first().boundingBox();
    assert.ok(
      button && list && button.y + button.height <= list.y,
      'Wiki search sits above the page list'
    );
  }
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Search', exact: true });
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
}

async function wikiNavigation(browser: Browser) {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 900 }
  });
  const singlePage = await page.goto(`${origin}/single-page-wiki`);
  assert.equal(singlePage?.status(), 200, 'The single-page Wiki renders');
  await hydrated(page);
  await page
    .getByRole('heading', { name: 'Single-page Wiki', level: 1 })
    .waitFor();
  await checkWikiSearch(page, 'header');
  assert.equal(
    await page.locator('[data-wiki-sidebar]').count(),
    0,
    'A Wiki with one navigation item has no sidebar'
  );
  await checkWikiFixtures(origin);
  for (const route of WIKI_ROUTES) {
    await page.goto(`${origin}${route}`);
    await hydrated(page);
    if (route === '/wiki') {
      await page.locator('[data-wiki-sidebar]').waitFor();
      await checkWikiSearch(page, 'sidebar');
      await page.setViewportSize({ width: 412, height: 900 });
      await checkWikiSearch(page, 'header');
      await page.setViewportSize({ width: 1920, height: 900 });
      // #239: the wiki's own column carries the version at its foot, and the
      // footer leaves it out while the column is drawn — and takes it back
      // when the column goes.
      assert.deepEqual(
        await versionPlacement(page),
        { foot: 1, footer: 0 },
        'With the wiki sidebar the version sits at its foot alone'
      );
      // Inside the column's one labelled navigation landmark, beside the
      // tree it scrolls under (review of #239, round 2).
      const landmark = await page
        .locator('[data-wiki-sidebar] [data-duxt-sidebar-foot]')
        .evaluate((foot) => {
          const nav = foot.closest('nav[aria-label]');
          return {
            label: nav?.getAttribute('aria-label') ?? '',
            tree: nav?.querySelectorAll('[data-duxt-navigation-folder], a')
              .length,
            landmarks: document.querySelectorAll('[data-wiki-sidebar] nav')
              .length
          };
        });
      assert.ok(
        landmark.label && landmark.tree! > 1 && landmark.landmarks === 1,
        `The wiki column's foot and tree share one labelled navigation: ${JSON.stringify(landmark)}`
      );
      // And axe agrees, in the state only a click reaches: nothing in the
      // shown column sits outside a landmark.
      await page.addScriptTag({
        path: createRequire(import.meta.url).resolve('axe-core/axe.min.js')
      });
      const outside = await page.evaluate(async () => {
        const { violations } = await (
          window as unknown as {
            axe: {
              run: (
                context: unknown,
                options: unknown
              ) => Promise<{
                violations: { nodes: { target: string[] }[] }[];
              }>;
            };
          }
        ).axe.run(
          { include: [['[data-wiki-sidebar]']] },
          { runOnly: ['region'] }
        );
        return violations.flatMap((violation) =>
          violation.nodes.map((node) => node.target.join(' '))
        );
      });
      assert.deepEqual(
        outside,
        [],
        'Nothing in the wiki column sits outside a landmark'
      );
      await page
        .getByRole('button', { name: 'Hide wiki sidebar', exact: true })
        .click();
      assert.equal(await page.locator('[data-wiki-sidebar]').count(), 0);
      await checkWikiSearch(page, 'header');
      assert.deepEqual(
        await versionPlacement(page),
        { foot: 0, footer: 1 },
        'Without the wiki sidebar the footer names the version'
      );
      const history = page.locator('main nav a[href="#history"]');
      await history.focus();
      await page.keyboard.press('Enter');
      await page.waitForURL((url) => url.hash === '#history');
      assert.equal(new URL(page.url()).hash, '#history');
      await page.setViewportSize({ width: 412, height: 900 });
      await page.locator('[data-duxt-outline-trigger]').click();
      await page
        .getByRole('dialog')
        .locator('nav a[href="#history"]')
        .waitFor();
      await page.keyboard.press('Escape');
      await page.setViewportSize({ width: 1920, height: 900 });
    }
  }
  await page.goto(`${origin}/wiki/target`);
  await hydrated(page);
  const wideArticle = await page.locator('[data-wiki-article]').boundingBox();
  assert.ok(
    wideArticle && wideArticle.width > 768,
    'fullWidth expands wiki prose beyond the reading width'
  );
  await page.locator('[data-wiki-sidebar]').waitFor();
  await page.locator('main nav a[href="#part"]').waitFor();
  for (const route of WIKI_DEMO_ROUTES) {
    const response = await page.goto(`${demoOrigin}${route}`);
    assert.equal(response?.status(), 200, `${route}: demo page renders`);
    await hydrated(page);
    await page.locator('[data-wiki-article]').waitFor();
    if (route === '/wiki/lumen-harbour') {
      await checkWikiSearch(page, 'sidebar');
      const arrival = page.locator('main nav a[href="#arrival"]');
      await arrival.focus();
      await page.keyboard.press('Enter');
      await page.waitForURL((url) => url.hash === '#arrival');
      assert.equal(new URL(page.url()).hash, '#arrival');
    } else {
      await page
        .locator('[data-wiki-category] a[href="/wiki/crown-light"]')
        .click();
      await page.waitForURL((url) => url.pathname === '/wiki/crown-light');
      await hydrated(page);
      await page.locator('[data-infobox]').waitFor();
      assert.equal(new URL(page.url()).pathname, '/wiki/crown-light');
    }
  }
  await page.goto(`${demoOrigin}/de-DE/wiki`);
  await hydrated(page);
  const harbour = page
    .locator('main .typeset p a[href="/de-DE/wiki/lumen-harbour"]')
    .first();
  assert.equal(await harbour.getAttribute('href'), '/de-DE/wiki/lumen-harbour');
  await harbour.click();
  await page.waitForURL((url) => url.pathname === '/de-DE/wiki/lumen-harbour');
  await hydrated(page);
  assert.equal(new URL(page.url()).pathname, '/de-DE/wiki/lumen-harbour');
  await page
    .getByRole('heading', { level: 1, name: 'Lumen Harbour', exact: true })
    .waitFor();
  await page
    .getByRole('status')
    .filter({
      hasText: 'Diese Seite ist noch nicht in deiner Sprache verfügbar'
    })
    .waitFor();
  console.log(
    'Wiki demo: keyboard navigation through headings, category navigation and authored German link to visible English fallback passed.'
  );
  await page.close();
}

async function navigation(browser: Browser) {
  // Start without the locale cookie set by the German wiki demo.
  const page = await browser.newPage({ locale: 'en-GB' });
  // #222: on a 2,560 px window the landing page stops at 90rem = 1440px
  // although the docs span the window — header, bands and the preview frame
  // alike — and goes to the window's edges only with `duxt.landing.wide`,
  // which the fixture turns on for one request.
  await page.setViewportSize({ width: 2560, height: 1200 });
  const landingWidth = async (query: string) => {
    await page.goto(`${origin}/${query}`);
    await hydrated(page);
    return page.evaluate(() => ({
      mode: document
        .querySelector('#duxt-main > [data-duxt-landing]')
        ?.getAttribute('data-duxt-landing'),
      widest: Math.max(
        ...[
          ...document.querySelectorAll(
            'header [class*="max-w-(--duxt-container-width)"], #duxt-main [class*="max-w-(--duxt-container-width)"]'
          )
        ].map((element) => element.getBoundingClientRect().width)
      ),
      bands: document.querySelectorAll(
        '#duxt-main [class*="max-w-(--duxt-container-width)"]'
      ).length,
      // #239: the footer, its rule included, stops at the container too.
      footer: document.querySelector('footer')?.getBoundingClientRect().width
    }));
  };
  const contained = await landingWidth('');
  const defaultGrid = page.getByRole('region', {
    name: 'What duxt brings to your docs'
  });
  assert.equal(await defaultGrid.getByRole('heading', { level: 3 }).count(), 8);
  await page
    .getByRole('heading', {
      name: 'The publishing system around your content',
      exact: true
    })
    .waitFor();
  const firstBand = await page
    .getByRole('heading', {
      name: 'One line, and the folder is a site',
      exact: true
    })
    .evaluate(
      (heading) => heading.closest('section')!.getBoundingClientRect().top
    );
  assert.ok(
    firstBand >= 1200,
    `The first landing band starts below the viewport: ${firstBand}px`
  );
  const demo = await page
    .locator('[aria-labelledby="duxt-demo"] [data-duxt-window]')
    .boundingBox();
  assert.ok(
    demo &&
      demo.y >= 1200 * 0.55 &&
      demo.y <= 1200 * 0.7 &&
      demo.y + demo.height > 1200,
    `The browser window starts in the lower part of the hero and extends below the viewport: ${JSON.stringify(demo)}`
  );
  assert.equal(contained.mode, 'contained');
  assert.ok(contained.bands > 0, 'the landing page draws its bands');
  assert.ok(
    contained.widest <= 1440,
    `the landing page keeps the container width by default: ${JSON.stringify(contained)}`
  );
  assert.ok(
    contained.footer !== undefined && contained.footer <= 1440,
    `the landing footer keeps the container width, rule included: ${JSON.stringify(contained)}`
  );
  const wide = await landingWidth('?fixture-landing=wide');
  const featureGrid = page.getByRole('region', { name: 'Fixture features' });
  await featureGrid
    .getByRole('heading', { name: 'Fixture features' })
    .waitFor();
  await featureGrid.getByText('Fixture feature', { exact: true }).waitFor();
  assert.equal(wide.mode, 'wide');
  assert.ok(
    wide.widest > 2400,
    `with landing.wide the landing page spans the window: ${JSON.stringify(wide)}`
  );
  // A site that writes `none` itself keeps its landing page contained (#269),
  // and the setting widens a site that chose the centred width too.
  const explicit = await landingWidth('?fixture-container=none');
  assert.ok(
    explicit.widest <= 1440,
    `a site's own \`none\` leaves the landing page contained: ${JSON.stringify(explicit)}`
  );
  const centredWide = await landingWidth(
    '?fixture-container=90rem&fixture-landing=wide'
  );
  assert.equal(centredWide.mode, 'wide');
  assert.ok(
    centredWide.widest > 2400,
    `at 90rem landing.wide still spans the window: ${JSON.stringify(centredWide)}`
  );
  console.log(
    `Landing width: ${contained.widest}px by default, ${wide.widest}px with landing.wide; ${explicit.widest}px on a site's own none, ${centredWide.widest}px with landing.wide at 90rem; 2560px window.`
  );
  // #184: the overview leads the release sidebar, then every release newest
  // first by semantic version, labelled `vX.Y.Z` whether or not CHANGELOG.md
  // wrote the `v`.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${origin}/releases`);
  await hydrated(page);
  // The tree's links, not the layer's own at the sidebar's foot (#239).
  const releaseLinks = await page
    .getByRole('navigation', { name: 'Releases', exact: true })
    .locator('a:not([data-duxt-sidebar-foot] a)')
    .evaluateAll((links) =>
      links.map((link) => ({
        href: new URL((link as HTMLAnchorElement).href).pathname,
        text: link.textContent?.trim() ?? ''
      }))
    );
  assert.equal(releaseLinks[0]?.href, '/releases', 'the overview comes first');
  const versions = releaseLinks.slice(1).map((link) => link.text);
  assert.ok(versions.length > 10, 'the sidebar lists the releases');
  assert.ok(
    versions.every((text) => /^v\d+\.\d+\.\d+/.test(text)),
    `every release is labelled vX.Y.Z: ${versions.join(', ')}`
  );
  const numbers = versions.map((text) => text.slice(1).split('.').map(Number));
  for (let index = 1; index < numbers.length; index++) {
    const [a, b] = [numbers[index - 1]!, numbers[index]!];
    const newer = a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!;
    assert.ok(
      newer > 0,
      `releases run newest first: ${versions[index - 1]} before ${versions[index]}`
    );
  }
  console.log(
    'Release sidebar: overview first, then every release newest first as vX.Y.Z passed.'
  );
  // #220: the version picker only where choosing a version changes what is
  // read. The releases and the demo changelog have no version to choose; the
  // documentation has several.
  const versionPicker = () =>
    page
      .locator('[data-duxt-sidebar-head] [data-duxt-version-trigger]')
      .count();
  assert.equal(await versionPicker(), 0, 'No version picker on /releases');
  for (const [path, expected] of [
    ['/getting-started/installation', 1]
  ] as const) {
    await page.goto(`${origin}${path}`);
    await hydrated(page);
    await page.locator('[data-duxt-sidebar-head]').waitFor();
    assert.equal(
      await versionPicker(),
      expected,
      `${path} ${expected ? 'keeps' : 'has no'} version picker`
    );
  }
  console.log(
    'Version picker: hidden on the releases and the changelog, kept on versioned docs.'
  );
  await checkHeaderVersion(browser, origin, demoOrigin);
  // The navbar and the landing page are ahead of the release: a page it does
  // not have yet opens in an upcoming edition instead of a 404.
  await checkPendingLiveWindow(browser);
  await page.goto(`${origin}/`);
  await hydrated(page);
  await page.getByRole('button', { name: 'Resources' }).click();
  await page.getByRole('menuitem', { name: /Starter template/ }).waitFor();
  const siteLinks = await page
    .locator('a[href^="/"]')
    .evaluateAll((links) => [
      ...new Set(links.map((link) => link.getAttribute('href')!.split('#')[0]!))
    ]);
  assert.ok(
    siteLinks.includes('/sources/sources'),
    'The landing page links a page the release does not have'
  );
  for (const href of siteLinks) {
    const { status } = await fetch(`${origin}${href}`);
    assert.equal(status, 200, `The landing page links ${href}`);
  }
  // A redirect has no named route, and its link must keep the language.
  const german = await (await fetch(`${origin}/de-DE`)).text();
  assert.match(german, /href="\/de-DE\/sources\/sources"/);
  console.log(
    `Site links: ${siteLinks.length} on the landing page open, unreleased pages included.`
  );
  await checkDecisionLog(page, origin);
  // The links `duxt.legal` names carry the layer's label in every language.
  for (const [path, label] of [
    ['/getting-started/installation', 'Legal notice'],
    ['/de-DE/getting-started/installation', 'Impressum']
  ] as const) {
    await page.goto(`${origin}${path}`);
    assert.equal(
      await page
        .locator('footer')
        .getByRole('link', { name: label, exact: true })
        .getAttribute('href'),
      'https://kirch.dev/impressum'
    );
  }
  console.log('Legal links: labelled by the layer in the reader language.');
  await page.goto(`${demoOrigin}/changelog`);
  await hydrated(page);
  await page.locator('[data-duxt-sidebar-head]').waitFor();
  assert.equal(await versionPicker(), 0, 'No version picker on /changelog');
  for (const [from, to, status] of [
    ['/demo/v2.x/changelog', '/changelog', 301],
    ['/de-DE/demo/v1.x/changelog/v0.5.0', '/de-DE/changelog/v0.5.0', 301],
    ['/demo/main/changelog/no-such-release', '/changelog', 301],
    ['/demo/v2.x/changelog-flat', '/changelog-flat', 301],
    [
      '/demo/v2.x/changelog?return=/guide?tab=go&src=legacy',
      '/changelog?return=/guide?tab=go&src=legacy',
      301
    ],
    ['/demo/v2.x', '/docs/v2.x', 301],
    ['/demo/v2.x/changelog/feed.json', '/v2.x/changelog/feed.json', 301],
    ['/demo/echo/items?probe=redirect', '/echo/items?probe=redirect', 308]
  ] as const) {
    const response = await fetch(origin + from, {
      redirect: 'manual',
      method: status === 308 ? 'POST' : 'GET'
    });
    assert.equal(response.status, status, from);
    assert.equal(
      response.headers.get('location'),
      `https://demo.duxt.page${to}`,
      from
    );
  }
  const feed = await fetch(`${demoOrigin}/v2.x/changelog/feed.json`, {
    redirect: 'manual'
  });
  assert.equal(feed.status, 200);
  assert.deepEqual(await feed.json(), {
    fixture: 'live handler under a retired changelog prefix'
  });
}

async function sidebarHead(browser: Browser) {
  const page = await browser.newPage({
    locale: 'en-GB',
    viewport: { width: 1280, height: 800 }
  });
  await page.goto(`${origin}/getting-started/installation`);
  await hydrated(page);
  await page.locator('[data-duxt-sidebar-head] button:has(kbd)').waitFor();
  assert.equal(
    await page
      .locator('header button:has(kbd)')
      .filter({ visible: true })
      .count(),
    0,
    'Search leaves the header where the sidebar head carries it'
  );
  // #221: the version picker is one line, the height of the search field
  // above it.
  const headHeights = await page.evaluate(() => {
    const head = document.querySelector('[data-duxt-sidebar-head]');
    const height = (selector: string) =>
      head?.querySelector(selector)?.getBoundingClientRect().height;
    return {
      search: height('button:has(kbd)'),
      version: height('[data-duxt-version-trigger]')
    };
  });
  assert.ok(
    headHeights.version !== undefined &&
      headHeights.version === headHeights.search,
    `The version picker is as tall as the search field: ${JSON.stringify(headHeights)}`
  );
  const group = (to: string) =>
    page.locator(`[data-duxt-sidebar-group="${to}"]`);
  async function opened(label: string, closed: string) {
    await page.waitForFunction(
      ([open, shut]) => {
        const of = (name: string) =>
          [...document.querySelectorAll('[data-duxt-sidebar-group] button')]
            .find((button) => button.textContent?.trim() === name)
            ?.getAttribute('data-state');
        return of(open) === 'open' && of(shut) === 'closed';
      },
      [label, closed]
    );
  }
  await opened('Get started', 'Writing pages');
  const writing = group('/writing').getByRole('button', {
    name: 'Writing pages',
    exact: true
  });
  await writing.click();
  assert.equal(await writing.getAttribute('data-state'), 'open');
  // Arrival by a link inside another group opens that group, and only it.
  await group('/writing').locator('a[href^="/writing/"]').first().click();
  await page.waitForURL((url) => url.pathname.startsWith('/writing/'));
  // The URL moves before the page has loaded, and the click above already
  // opened this group: only the marked entry says the reader has arrived.
  await group('/writing')
    .locator('a[aria-current="page"][href^="/writing/"]')
    .waitFor();
  await opened('Writing pages', 'Get started');
  // The back button is an arrival too.
  await page.goBack();
  await page.waitForURL(
    (url) => url.pathname === '/getting-started/installation'
  );
  await opened('Get started', 'Writing pages');
  // A reader who folded the current group and moves on inside it arrives in
  // it again, so it opens again.
  await group('/getting-started')
    .getByRole('button', { name: 'Get started', exact: true })
    .click();
  assert.equal(
    await group('/getting-started')
      .getByRole('button', { name: 'Get started', exact: true })
      .getAttribute('data-state'),
    'closed'
  );
  await page
    .getByRole('navigation', { name: 'Page navigation', exact: true })
    .locator('a')
    .last()
    .click();
  await page.waitForURL((url) => url.pathname.startsWith('/getting-started/'));
  await page.waitForFunction(
    () =>
      document
        .querySelector(
          '[data-duxt-sidebar-group="/getting-started"] > [data-state]'
        )
        ?.getAttribute('data-state') === 'open'
  );
  // And a deep link.
  await page.goto(`${origin}/reference/configuration`);
  await hydrated(page);
  await opened('Reference', 'Get started');
  // The sections are an accordion: opening one folds the open one. Below
  // them the same rule holds per level (#239): opening a folder folds its
  // open sibling.
  const sectionButton = (to: string, name: string) =>
    group(to).getByRole('button', { name, exact: true });
  await sectionButton('/getting-started', 'Get started').click();
  await opened('Get started', 'Reference');
  await sectionButton('/reference', 'Reference').click();
  await opened('Reference', 'Get started');
  // A first-level page lies on its group's line and lights its segment.
  const lit = await page.evaluate(() => {
    const current = document.querySelector(
      '[data-duxt-sidebar] a[aria-current="page"]'
    )!;
    const probe = document.createElement('span');
    probe.style.color = 'var(--primary)';
    document.body.append(probe);
    const primary = getComputedStyle(probe).color;
    probe.remove();
    return getComputedStyle(current).borderInlineStartColor === primary;
  });
  assert.ok(lit, 'A first-level page lights its segment on the line');
  await page.close();
  console.log(
    'Sidebar head: search beside the tree, groups opening on arrival by link, back button, deep link and in-group navigation passed.'
  );
}

/** The sidebar's deeper levels, its other layouts and the demo's notice. */
async function demoSidebar(browser: Browser) {
  const page = await browser.newPage({
    locale: 'en-GB',
    viewport: { width: 1280, height: 800 }
  });
  const group = (to: string) =>
    page.locator(`[data-duxt-sidebar-group="${to}"]`);
  // Deeper levels live in the demo's nested-folder area: the documentation
  // keeps one level below each section, so this fixture is where a folder
  // below a group is drawn at all.
  await page.goto(`${demoOrigin}/docs/nesting/harbour/arrival`);
  await hydrated(page);
  const nest = group('/docs');
  // Match the title prefix: Harbour's `since` marker contributes its version
  // to the accessible name (`since-badges.ts`).
  const folderButton = (name: string) =>
    nest.getByRole('button', { name: new RegExp(`^${name}\\b`) });
  const folderStates = ([a, b]: [string, string]) =>
    page.waitForFunction(
      ([open, shut]) => {
        const state = (name: string) =>
          [
            ...document.querySelectorAll(
              '[data-duxt-sidebar-group="/docs"] [data-duxt-navigation-folder] > [data-state] > button'
            )
          ]
            .find((button) => {
              const title = button
                .querySelector('[data-duxt-navigation-title]')
                ?.cloneNode(true) as Element | undefined;
              title?.querySelector('[data-duxt-since]')?.remove();
              return title?.textContent?.trim() === name;
            })
            ?.getAttribute('data-state');
        return state(open!) === 'open' && state(shut!) === 'closed';
      },
      [a, b]
    );
  await folderStates(['Harbour', 'Ridge']);
  // Opening a folder folds its open sibling.
  await folderButton('Ridge').click();
  await folderStates(['Ridge', 'Harbour']);
  await folderButton('Harbour').click();
  await folderStates(['Harbour', 'Ridge']);
  // #239: one line per group, a page below a folder steps in without a
  // segment of its own, and a folder reads as an entry, not as the heading.
  const drawn = await page.evaluate(() => {
    const sidebar = document.querySelector('[data-duxt-sidebar]')!;
    const current = sidebar.querySelector('a[aria-current="page"]')!;
    const style = (element: Element | null | undefined) =>
      element ? getComputedStyle(element) : undefined;
    const probe = document.createElement('span');
    probe.style.color = 'var(--primary)';
    document.body.append(probe);
    const primary = getComputedStyle(probe).color;
    probe.remove();
    const heading = sidebar.querySelector(
      '[data-duxt-sidebar-group="/docs"] > [data-state] > button'
    );
    const folder = sidebar.querySelector(
      '[data-duxt-sidebar-group="/docs"] [data-duxt-navigation-folder] > [data-state] > button'
    );
    const lines: string[] = [];
    for (
      let list = current.closest('ul');
      list && list.closest('[data-duxt-sidebar-group]');
      list = list.parentElement?.closest('ul') ?? null
    )
      if (style(list)?.borderInlineStartWidth === '1px')
        lines.push(list.className);
    return {
      segment: style(current)?.borderInlineStartColor,
      text: style(current)?.color,
      primary,
      lines: lines.length,
      heading: style(heading)?.fontWeight,
      folder: style(folder)?.fontWeight
    };
  });
  assert.notEqual(
    drawn.segment,
    drawn.primary,
    `A page below a folder has no segment: ${JSON.stringify(drawn)}`
  );
  assert.equal(
    drawn.text,
    drawn.primary,
    `The current page below a folder keeps its active text colour: ${JSON.stringify(drawn)}`
  );
  assert.equal(
    drawn.lines,
    1,
    `The current page sits under its group's one line: ${JSON.stringify(drawn)}`
  );
  assert.ok(
    Number(drawn.folder) < Number(drawn.heading),
    `A folder below a section reads as an entry: ${JSON.stringify(drawn)}`
  );
  // #239: the layer's version at the foot of the sidebar, and not in the
  // footer beside it.
  const foot = await page.evaluate(() => {
    const at = document.querySelector('[data-duxt-sidebar-foot]');
    const tree = document.querySelector('[data-duxt-sidebar-tree]');
    const footer = document.querySelector('footer');
    return {
      text: at?.textContent?.replace(/\s+/g, ' ').trim(),
      below:
        at && tree
          ? at.getBoundingClientRect().top >=
            tree.getBoundingClientRect().bottom
          : false,
      footer: footer
        ? [...footer.querySelectorAll('a')]
            .filter((link) => link.checkVisibility())
            .some((link) => /duxt\s+v\d/.test(link.textContent ?? ''))
        : true
    };
  });
  assert.match(foot.text ?? '', /duxt v\d/, 'The sidebar names the layer');
  assert.ok(foot.below, 'The version sits below the tree, outside its scroll');
  assert.ok(!foot.footer, 'The footer leaves the version to the sidebar');
  // The folder fixture keeps a badged and a plain page visible across selection.
  const sidebar = page.locator('[data-duxt-sidebar]:visible');
  // Some system fonts draw weights 400 and 500 with the same face.
  await page.addStyleTag({
    content: '[data-duxt-sidebar] { --font-weight-medium: 700; }'
  });
  const moorings = sidebar.locator('a[href="/docs/nesting/harbour/moorings"]');
  const arrival = sidebar.locator('a[href="/docs/nesting/harbour/arrival"]');
  const mooringsTitle = moorings.locator('[data-duxt-navigation-title]');
  const arrivalTitle = arrival.locator('[data-duxt-navigation-title]');
  const newBadge = mooringsTitle.locator('[data-duxt-since]');
  const geometry = async () => {
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const mooringsBox = await mooringsTitle.boundingBox();
    const arrivalBox = await arrivalTitle.boundingBox();
    const badgeBox = await newBadge.boundingBox();
    assert.ok(
      mooringsBox && arrivalBox && badgeBox,
      'both titles and the New badge are visible'
    );
    return {
      mooringsWidth: mooringsBox.width,
      arrivalWidth: arrivalBox.width,
      // Measure within the label so a viewport offset affects neither state.
      badgeX: badgeBox.x - mooringsBox.x
    };
  };
  await arrival.and(page.locator('[aria-current="page"]')).waitFor();
  const before = await geometry();
  await moorings.hover();
  const hovered = await geometry();
  await moorings.click();
  await moorings.and(page.locator('[aria-current="page"]')).waitFor();
  await page.mouse.move(0, 0);
  const selected = await geometry();
  for (const [state, after] of [
    ['hover', hovered],
    ['selection', selected]
  ] as const) {
    for (const metric of ['mooringsWidth', 'arrivalWidth', 'badgeX'] as const) {
      assert.ok(
        Math.abs(before[metric] - after[metric]) <= 0.5,
        `Sidebar ${metric} shifted on ${state} (${before[metric]}px → ${after[metric]}px)`
      );
    }
  }

  // #239, review round 1: the API reference's layout draws the same sidebar
  // and must tell the footer so; below `lg`, where no column is drawn, the
  // footer keeps the version.
  await page.goto(`${demoOrigin}/openapi/demo/echoconsignment`);
  await hydrated(page);
  await page.locator('[data-duxt-sidebar-foot]').waitFor();
  assert.deepEqual(
    await versionPlacement(page),
    { foot: 1, footer: 0 },
    'The API reference shows the version once, at the sidebar foot'
  );
  await page.setViewportSize({ width: 412, height: 900 });
  assert.deepEqual(
    await versionPlacement(page),
    { foot: 0, footer: 1 },
    'Below lg the API reference footer names the version'
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  console.log(
    'Sidebar (#239): sections fold as an accordion, one folder open per level below them, the current page lights its segment on the line, and the version sits at the foot.'
  );
  for (const area of ['/openapi', '/bruno']) {
    await page.goto(demoOrigin + area);
    await hydrated(page);
    await group(area)
      .getByRole('button', { name: 'Consignments' })
      .first()
      .waitFor();
  }
  await page.goto(`${demoOrigin}/docs`);
  await hydrated(page);
  const notice = page.getByRole('status').filter({
    hasText: 'This is the duxt demo with fictional content.'
  });
  assert.equal(
    await notice
      .getByRole('link', { name: 'Visit duxt.app' })
      .getAttribute('href'),
    'https://duxt.app',
    'The demo docs show the notice with a link to duxt.app'
  );
  assert.equal(
    await notice.getByRole('button').count(),
    0,
    'The demo notice cannot be dismissed'
  );
  // #219: the footer sits beside the sidebar so it cannot push the column up.
  // `checkPinnedNotice` holds the bounds of the column itself.
  const columns = await page.evaluate(() => ({
    sidebar: document
      .querySelector('[data-duxt-sidebar-column]')
      ?.getBoundingClientRect().right,
    footer: document.querySelector('footer')?.getBoundingClientRect().left
  }));
  assert.ok(
    columns.sidebar !== undefined &&
      columns.footer !== undefined &&
      columns.footer >= columns.sidebar,
    `The footer sits beside the sidebar, not under it: ${JSON.stringify(columns)}`
  );
  // Simulate a reader who closed the original English notice.
  await page.evaluate(() =>
    localStorage.setItem('duxt:announcements', JSON.stringify(['7ok7xj']))
  );
  await page.goto(`${demoOrigin}/de-DE/changelog`);
  await hydrated(page);
  await page
    .getByRole('status')
    .filter({ hasText: 'Das ist die duxt-Demo mit erfundenen Inhalten.' })
    .getByRole('link', { name: 'duxt.app besuchen' })
    .waitFor();
  await page.close();
}

async function sidebarModes(browser: Browser) {
  const page = await browser.newPage({
    locale: 'en-GB',
    viewport: { width: 1280, height: 800 }
  });
  const group = (to: string) =>
    page.locator(`[data-duxt-sidebar-group="${to}"]`);
  // The other two shapes, in requests of their own: duxt.app itself uses
  // groups, and the fixture layer renders a request in another mode.
  await page.goto(
    `${origin}/getting-started/installation?fixture-sidebar=picker`
  );
  await hydrated(page);
  const picker = page.locator('[data-duxt-section-picker]');
  await picker.waitFor();
  assert.equal(await page.locator('[data-duxt-sidebar-group]').count(), 0);
  await picker.click();
  await page
    .getByRole('menuitem', { name: 'Writing pages', exact: true })
    .click();
  // The section's URL is a redirect to its first page, so the server answers
  // and the fixture's mode has to be asked for again.
  await page.waitForURL((url) => url.pathname.startsWith('/writing/'));
  await page.goto(
    `${origin}${new URL(page.url()).pathname}?fixture-sidebar=picker`
  );
  await hydrated(page);
  await page.waitForFunction(() =>
    document
      .querySelector('[data-duxt-section-picker]')
      ?.textContent?.includes('Writing pages')
  );
  await page.goto(`${origin}/reference/configuration?fixture-sidebar=fixed`);
  await hydrated(page);
  await page.locator('[data-duxt-sidebar-group]').first().waitFor();
  // The group itself has no toggle; folders inside it still fold.
  assert.equal(
    await page.locator('[data-duxt-sidebar-group] > [data-state]').count(),
    0,
    'Groups that cannot fold draw no toggle'
  );
  assert.ok(
    (await page.locator('[data-duxt-sidebar-group] > p').count()) > 1,
    'Groups that cannot fold draw their label as a heading'
  );
  assert.ok(
    await group('/reference').locator('a').first().isVisible(),
    'Every group is open when groups cannot fold'
  );
  // Without `sections` the folders are the groups, and `collapsible: false`
  // opens them the same way.
  await page.goto(
    `${origin}/checkout/reference/configuration?fixture-sidebar=folders`
  );
  await hydrated(page);
  const top = '[data-duxt-sidebar-tree] > div > ul > li';
  await page
    .locator(`${top} > [data-duxt-navigation-heading]`)
    .first()
    .waitFor();
  assert.equal(
    await page.locator(`${top} > [data-state]`).count(),
    0,
    'Folder groups that cannot fold draw no toggle'
  );
  assert.ok(
    await page
      .locator(`${top} > [data-duxt-navigation-heading] + ul a`)
      .first()
      .isVisible(),
    'Folder groups that cannot fold are open'
  );
  // Moving from one folder to another opens the one arrived in and folds the
  // one left, as section groups do.
  await page.goto(
    `${origin}/checkout/writing/pages?fixture-sidebar=folders-open`
  );
  await hydrated(page);
  const folder = (name: string) =>
    page.locator(top).filter({
      has: page.getByRole('button', { name, exact: true })
    });
  const folderState = (name: string) =>
    folder(name)
      .getByRole('button', { name, exact: true })
      .getAttribute('data-state');
  assert.equal(await folderState('Writing pages'), 'open');
  assert.equal(await folderState('Reference'), 'closed');
  await folder('Reference')
    .getByRole('button', { name: 'Reference', exact: true })
    .click();
  await folder('Reference').locator('a').first().click();
  await page.waitForURL((url) =>
    url.pathname.startsWith('/checkout/reference')
  );
  await page.waitForFunction(() => {
    const state = (name: string) =>
      [...document.querySelectorAll('[data-duxt-sidebar] button')]
        .find((button) => button.textContent?.trim() === name)
        ?.getAttribute('data-state');
    return state('Reference') === 'open' && state('Writing pages') === 'closed';
  });
  // #239: `sidebar.poweredBy: false` drops the version from the sidebar
  // alone; the footer, governed by `poweredBy`, takes its line back.
  await page.goto(
    `${origin}/reference/configuration?fixture-sidebar=no-version`
  );
  await hydrated(page);
  await page.locator('[data-duxt-sidebar]').waitFor();
  assert.equal(
    await page.locator('[data-duxt-sidebar-foot]').count(),
    0,
    'sidebar.poweredBy: false drops the version from the sidebar'
  );
  assert.ok(
    await page
      .locator('footer a')
      .filter({ hasText: /duxt\s+v\d/ })
      .isVisible(),
    'Without the sidebar version the footer keeps its line'
  );
  // With a picker, a single-page section keeps search in the header. With groups the tree is the same on every page, and so is its head.
  for (const [mode, inHeader] of [
    ['single', 1],
    ['single-groups', 0]
  ] as const) {
    await page.goto(
      `${origin}/reference/configuration?fixture-sidebar=${mode}`
    );
    await hydrated(page);
    await page.locator('[data-duxt-sidebar]').waitFor();
    assert.equal(
      await page
        .locator('header button:has(kbd)')
        .filter({ visible: true })
        .count(),
      inHeader,
      `${mode}: where a single-page section has search, in the header`
    );
    assert.equal(
      await page.locator('[data-duxt-sidebar] button:has(kbd)').count(),
      1 - inHeader,
      `${mode}: where a single-page section has search, in the sidebar`
    );
  }
  assert.ok(
    await group('/getting-started').isVisible(),
    'single-groups: the groups stay available'
  );
  await page.goto(`${origin}/reference/configuration?fixture-sidebar=single`);
  await hydrated(page);
  const singlePicker = page.locator(
    '[data-duxt-sidebar] [data-duxt-section-picker]'
  );
  await singlePicker.click();
  await page
    .getByRole('menuitem', { name: 'Get started', exact: true })
    .click();
  await page.waitForURL(
    (url) => url.pathname === '/getting-started/installation'
  );
  await page.locator('[data-duxt-sidebar] button:has(kbd)').waitFor();
  // A long section name wraps inside the head instead of being cut.
  await page.goto(
    `${origin}/getting-started/installation?fixture-sidebar=long`
  );
  await hydrated(page);
  const fits = await page
    .locator('[data-duxt-sidebar] [data-duxt-section-picker]')
    .evaluate((button) => {
      const label = button.querySelector('[data-duxt-section-picker-label]')!;
      const head = button.closest('[data-duxt-sidebar-head]')!;
      return (
        label.scrollWidth <= label.clientWidth &&
        button.scrollWidth <= button.clientWidth &&
        button.getBoundingClientRect().right <=
          head.getBoundingClientRect().right + 0.5 &&
        (label.textContent ?? '').includes('far wider than the sidebar')
      );
    });
  assert.ok(fits, 'a long section label is shown whole, inside the head');
  console.log(
    'Sidebar modes: the section picker, groups and folders that cannot fold, moving between folders, a single-page section in both modes and a long label passed.'
  );
}

/**
 * A switch to a version without the page lands at that version's start, which
 * names the page and links back to it. Starts on the echo operation.
 */
async function checkVersionNotice(browser: Browser) {
  const page = await browser.newPage({
    locale: 'en-GB',
    viewport: { width: 1280, height: 800 }
  });
  const notice = page.locator('[data-duxt-version-notice]');
  const choose = async (version: string) => {
    await page
      .locator('[data-duxt-version-trigger]')
      .filter({ visible: true })
      .first()
      .click();
    await page.getByRole('menuitem').filter({ hasText: version }).click();
  };
  const landed = (pathname: string, from: string) =>
    page.waitForURL(
      (url) =>
        url.pathname === pathname &&
        decodeURIComponent(url.hash) === `#version-from=${from}`
    );

  // Switched from the foot of the page: the notice still has to be in view.
  const echo = '/openapi/demo/echoconsignment';
  await page.goto(demoOrigin + echo);
  await hydrated(page);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  assert.ok(await page.evaluate(() => window.scrollY > 0));
  await choose('v2.x');
  await landed('/v2.x/openapi', echo);
  await notice.waitFor();
  assert.match(
    await notice.innerText(),
    /Book a demo consignment does not exist in v2\.x/
  );
  await page.waitForFunction(() => window.scrollY === 0);
  await page.setViewportSize({ width: 320, height: 800 });
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= 320),
    'The start page with the notice does not scroll sideways at 320px'
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await notice
    .getByRole('link', { name: 'Back to Book a demo consignment in v3.x' })
    .click();
  await page.waitForURL(demoOrigin + echo);
  await page
    .getByRole('heading', { name: 'Book a demo consignment', level: 1 })
    .waitFor();
  assert.equal(await notice.count(), 0, 'The notice is gone on the way back');

  // The banner's link is a switch too; the canonical it shares is not.
  const shipments = '/v1.x/openapi/shipments/listshipments';
  await page.goto(demoOrigin + shipments);
  await hydrated(page);
  assert.equal(
    new URL((await page.locator('link[rel="canonical"]').getAttribute('href'))!)
      .hash,
    ''
  );
  await page.getByRole('link', { name: 'Go to v3.x', exact: true }).click();
  await landed('/openapi', shipments);
  await notice.waitFor();
  assert.match(
    await notice.innerText(),
    /List shipments does not exist in v3\.x/
  );

  // A version that has the page keeps it, and says nothing.
  await page.goto(`${demoOrigin}/docs/versions`);
  await hydrated(page);
  await choose('v2.x');
  await page.waitForURL((url) => url.pathname === '/docs/v2.x/versions');
  assert.equal(new URL(page.url()).hash, '');
  assert.equal(await notice.count(), 0, 'A page that exists needs no notice');
  // A hash alone decides nothing: the page has to exist, in this source.
  const follow = (path: string) =>
    page.evaluate((from) => {
      location.hash = `version-from=${from}`;
    }, path);
  for (const path of ['/docs/nowhere', echo, '/docs/v2.x/versions', '%']) {
    await follow('/docs/versions');
    await notice.waitFor();
    await follow(path);
    await notice.waitFor({ state: 'detached' });
    await page.waitForLoadState('networkidle');
    assert.equal(await notice.count(), 0, `${path} draws no notice`);
  }

  // The default version of duxt.app starts on its landing page.
  const release =
    process.env.DUXT_DOCS_RELEASES === 'few' ? 'v0.15.0' : '0.15.x';
  const branding = `/${release}/about/branding`;
  await page.goto(origin + branding);
  await hydrated(page);
  const title = await page.getByRole('heading', { level: 1 }).innerText();
  await choose('default');
  await landed('/', branding);
  await notice.waitFor();
  assert.ok(
    (await notice.innerText()).startsWith(`${title} does not exist in`)
  );
  await notice.getByRole('link').click();
  await page.waitForURL(origin + branding);
  await page.close();
  console.log(
    'Version switch (#684): a missing page is named with a way back, on an overview and on a landing page, and nowhere else.'
  );
}

async function checkPendingLiveWindow(browser: Browser) {
  const page = await browser.newPage();
  const mismatches = hydrationMessages(page);
  const release = Promise.withResolvers<void>();
  const guide = '/en-US/getting-started/installation';
  try {
    await page.route(`${origin}${guide}`, async (route) => {
      await release.promise;
      await route.continue();
    });
    await page.clock.install();
    await page.goto(`${origin}/en-US`, { waitUntil: 'domcontentloaded' });
    await hydrated(page);
    assert.deepEqual(mismatches, [], 'The start page hydrates cleanly');
    const preview = page.locator('[data-duxt-window]').first();
    await preview.scrollIntoViewIfNeeded();
    const iframe = preview.locator('iframe');
    await iframe.waitFor({ state: 'attached' });
    const previewPath = await iframe.getAttribute('src');
    assert.equal(previewPath, guide);
    assert.ok(
      (await preview.innerText()).includes(`${origin}${guide}`),
      'The pending preview names the origin of the request'
    );
    assert.equal(
      await iframe.evaluate(
        (frame: HTMLIFrameElement) => frame.contentWindow?.location.href
      ),
      'about:blank',
      'The first document is still pending'
    );
    await page.clock.runFor(500);
    assert.equal(
      await preview.getByRole('link', { name: 'Open' }).getAttribute('href'),
      previewPath,
      'Open keeps the configured page while the live preview is pending'
    );
    assert.doesNotMatch(await preview.innerText(), /about:blank/);
  } finally {
    release.resolve();
    await page.unrouteAll({ behavior: 'wait' });
    await page.close();
  }
}

async function components(browser: Browser, apiOrigin: string) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 }
  });
  const response = await page.goto(`${demoOrigin}/docs/diagrams`);
  assert.ok(
    response && response.ok(),
    'The diagram fixture must respond successfully'
  );
  const ssr = new JSDOM(await response.text());
  const built = ssr.window.document.querySelectorAll('[data-mermaid-built]');
  assert.equal(
    built.length,
    2,
    'The fence and MDC block must render in the HTML response'
  );
  for (const [index, label] of ['CUSTOMER_ACCOUNT', 'Right'].entries()) {
    for (const theme of ['light', 'dark']) {
      const svg = built[index]!.querySelector(
        `[data-mermaid-theme="${theme}"] svg`
      );
      assert.ok(
        svg?.textContent?.includes(label),
        `SSR Mermaid SVG missing ${label} in ${theme} mode`
      );
    }
  }
  ssr.window.close();
  await hydrated(page);
  const inline = page
    .locator('[data-duxt-mermaid] svg[aria-roledescription]')
    .filter({ visible: true });
  await page
    .locator('[data-reactive-diagram] svg[aria-roledescription]')
    .waitFor();
  const ids = await inline.evaluateAll((nodes) => nodes.map((node) => node.id));
  assert.equal(ids.length, 3);
  assert.equal(new Set(ids).size, 3);
  await checkMermaidWidths(page);
  await checkMermaidViewer(page);
  const diagram = page.locator('[data-reactive-diagram]');
  await page.locator('#diagram-source').fill('graph TD; Changed --> New');
  await diagram.locator('svg').filter({ hasText: 'Changed' }).waitFor();
  await page.getByRole('button', { name: 'Change diagram theme' }).click();
  await page.getByRole('button', { name: 'Change diagram theme' }).click();
  await page.locator('#diagram-source').fill('graph TD; Latest --> Wins');
  await diagram.locator('svg').filter({ hasText: 'Latest' }).waitFor();
  await page
    .locator('#diagram-source')
    .fill('graph TD; A["$$x^2 + y^2 = z^2$$"] --> B["Mathematics"]');
  await diagram.locator('svg .katex').waitFor();
  assert.equal(await diagram.locator('svg .katex-error').count(), 0);
  assert.match((await diagram.locator('svg .katex').textContent()) ?? '', /x/);
  await page.locator('#diagram-source').fill('invalid diagram syntax');
  const disclosure = diagram.locator('summary');
  await disclosure.waitFor();
  await disclosure.click();
  const authored = diagram.locator('details .whitespace-pre');
  await authored.waitFor();
  assert.equal(await diagram.locator('svg[aria-roledescription]').count(), 0);
  assert.match((await authored.textContent()) ?? '', /invalid diagram syntax/);
  console.log(
    'Mermaid: multiple instances, the viewer, reactive source, overlapping themes, mathematical labels and authored error fallback passed.'
  );

  // SYNCED TABS. What a group shows is read off the markup a reader sees —
  // the control that is on and the panel that is not hidden — never off the
  // `data-duxt-selected` marker the boot script itself moves.
  const showing = (group: ReturnType<typeof page.locator>) =>
    group.evaluate((root) => {
      const own = (selector: string) =>
        Array.from(root.querySelectorAll(selector)).filter(
          (element) => element.closest('[data-duxt-tabs]') === root
        );
      const choice = own('[data-duxt-tab-choice]').find(
        (element) =>
          element.getAttribute('data-state') === 'active' ||
          element.getAttribute('aria-pressed') === 'true'
      );
      const panel = own('[data-duxt-tab-panel]').find(
        (element) =>
          !element.hasAttribute('hidden') &&
          element.getAttribute('data-state') !== 'inactive'
      );
      return [
        choice?.getAttribute('data-duxt-tab-choice'),
        panel?.getAttribute('data-duxt-tab-panel')
      ];
    });
  const synced = page.locator('[data-duxt-sync="os"]');
  const unsynced = page.locator('[data-duxt-tabs]:not([data-duxt-sync])');
  const managers = page.locator('[data-duxt-sync="pm"]');
  const hydrationErrors: string[] = [];
  const onConsole = (message: { text: () => string }) => {
    if (/hydration/i.test(message.text())) hydrationErrors.push(message.text());
  };
  page.on('console', onConsole);
  await page.goto(`${demoOrigin}/docs/synced-tabs`);
  await hydrated(page);
  assert.equal(await synced.count(), 4, 'four groups synced on os');
  assert.deepEqual(await showing(synced.nth(0)), ['macOS', 'macOS']);
  // A pick made in the group WITHOUT Windows first: it must not outlive the
  // shared choice of a label that group lacks (review of #202).
  await synced.nth(2).getByRole('tab', { name: 'Linux' }).click();
  assert.deepEqual(await showing(synced.nth(0)), ['Linux', 'Linux']);
  await synced.nth(0).getByRole('tab', { name: 'Windows' }).click();
  assert.deepEqual(await showing(synced.nth(0)), ['Windows', 'Windows']);
  assert.deepEqual(
    await showing(synced.nth(1)),
    ['Windows', 'Windows'],
    'switching one group switches the other group on the same key'
  );
  assert.deepEqual(
    await showing(synced.nth(3)),
    ['Windows', 'Windows'],
    'a group with a wrapped tab switches with the rest'
  );
  assert.deepEqual(
    await showing(synced.nth(2)),
    ['macOS', 'macOS'],
    'a group without the remembered label shows its first tab, not its own earlier pick'
  );
  assert.deepEqual(
    await showing(unsynced.first()),
    ['macOS', 'macOS'],
    'a group without sync is left alone'
  );
  await managers.getByRole('button', { name: 'bun' }).click();
  assert.deepEqual(await showing(managers), ['bun', 'bun']);
  // The text of the panel a group shows — for groups whose labels repeat or
  // are missing, where the label alone cannot tell two panels apart.
  const panelText = (group: ReturnType<typeof page.locator>) =>
    group.evaluate((root) =>
      Array.from(root.querySelectorAll('[data-duxt-tab-panel]'))
        .filter(
          (element) =>
            element.closest('[data-duxt-tabs]') === root &&
            !element.hasAttribute('hidden') &&
            element.getAttribute('data-state') !== 'inactive'
        )
        .map((element) => element.textContent?.trim())
        .join(' | ')
    );
  // Two unnamed Bash fences share the label `bash` (review of #202, round 2):
  // storing that label must not take the selection back to the first.
  const twins = page.locator('[data-duxt-sync="shell"]');
  await twins.getByRole('tab', { name: 'bash' }).nth(1).click();
  assert.match(
    await panelText(twins),
    /curl/,
    'the second of two tabs with one label stays selectable'
  );
  // An unlabelled first tab still has its own trigger, and "Second" shows the
  // second panel, not the first (review of #202, round 2).
  const unlabelled = page
    .locator('[data-duxt-tabs]:not([data-duxt-sync])')
    .filter({ has: page.getByRole('tab', { name: 'Second' }) });
  assert.equal(
    await unlabelled.getByRole('tab').count(),
    2,
    'an unlabelled tab keeps its trigger'
  );
  assert.match(await panelText(unlabelled), /Unlabelled first panel/);
  await unlabelled.getByRole('tab', { name: 'Second' }).click();
  assert.match(
    await panelText(unlabelled),
    /The second panel/,
    'a trigger shows its own panel'
  );
  // Direct tabs beside a tab under a native `div`: three triggers, three
  // distinct panels (review of #202, round 3). The two tabs a callout holds
  // are not the group's (maintainer verdict on #192): plain content, no
  // trigger, shown whichever tab is selected.
  const mixed = page
    .locator('[data-duxt-tabs]:not([data-duxt-sync])')
    .filter({ has: page.getByRole('tab', { name: 'Under a div' }) });
  const mixedTabs = mixed.getByRole('tab');
  const triggerNames = (group: ReturnType<typeof page.locator>) =>
    group
      .getByRole('tab')
      .allTextContents()
      .then((names) => names.map((n) => n.trim()));
  assert.deepEqual(
    await triggerNames(mixed),
    ['Direct one', 'Direct two', 'Under a div'],
    "direct tabs and a tab under a div each keep a trigger; a callout's do not"
  );
  const controls = await mixedTabs.evaluateAll((tabs) =>
    tabs.map((tab) => tab.getAttribute('aria-controls'))
  );
  assert.equal(
    new Set(controls.filter(Boolean)).size,
    3,
    'direct and div-wrapped tabs each control a panel of their own'
  );
  for (const [name, text] of [
    ['Under a div', /The panel under a div/],
    ['Direct two', /The second direct panel/]
  ] as const) {
    await mixed.getByRole('tab', { name }).click();
    assert.match(await panelText(mixed), text, `"${name}" shows its own panel`);
    assert.ok(
      await mixed.getByText('The second callout panel').isVisible(),
      "a callout's tab is plain content, shown whichever tab is selected"
    );
  }
  // A tab inside a wrapper that never renders its slot, and one a component
  // draws from its template, are not the group's: no trigger for either, the
  // drawn one shown as plain content.
  const dropped = page
    .locator('[data-duxt-tabs]:not([data-duxt-sync])')
    .filter({ has: page.getByRole('tab', { name: 'Rendered' }) });
  assert.deepEqual(
    await triggerNames(dropped),
    ['Rendered'],
    "only the group's own tab has a trigger"
  );
  assert.match(await panelText(dropped), /The rendered panel/);
  assert.ok(
    await dropped.getByText('The panel a component drew').isVisible(),
    'a component-drawn tab is plain content'
  );
  // The first paint, with the app held back: only the server's markup and the
  // boot script run, so the remembered tab here is not Vue's doing.
  await page.route('**/_nuxt/**', (route) => route.abort());
  await page.goto(`${demoOrigin}/docs/synced-tabs`, { waitUntil: 'load' });
  assert.deepEqual(
    await showing(synced.nth(1)),
    ['Windows', 'Windows'],
    'the first paint already shows the remembered tab'
  );
  assert.deepEqual(await showing(synced.nth(2)), ['macOS', 'macOS']);
  assert.deepEqual(
    await showing(synced.nth(3)),
    ['Windows', 'Windows'],
    'a group whose remembered tab sits under a div has its triggers and panel before hydration (round 4)'
  );
  assert.deepEqual(await showing(managers), ['bun', 'bun']);
  // Before the app runs the server's markup is already the same.
  assert.deepEqual(await triggerNames(dropped), ['Rendered']);
  assert.match(await panelText(dropped), /The rendered panel/);
  assert.deepEqual(await triggerNames(mixed), [
    'Direct one',
    'Direct two',
    'Under a div'
  ]);
  await page.unroute('**/_nuxt/**');
  await stagedFirstPaint();
  await page.reload();
  await hydrated(page);
  for (const index of [0, 1])
    assert.deepEqual(
      await showing(synced.nth(index)),
      ['Windows', 'Windows'],
      'a reload keeps the choice'
    );
  assert.deepEqual(await showing(unsynced.first()), ['macOS', 'macOS']);
  await page.goto(`${demoOrigin}/docs/v2.x/synced-tabs`);
  await hydrated(page);
  assert.deepEqual(
    await showing(synced.nth(1)),
    ['Windows', 'Windows'],
    'another page keeps the choice'
  );
  assert.deepEqual(await showing(managers), ['bun', 'bun']);
  await synced.nth(1).getByRole('tab', { name: 'Linux' }).click();
  assert.deepEqual(await showing(synced.nth(0)), ['Linux', 'Linux']);
  page.off('console', onConsole);
  assert.deepEqual(hydrationErrors, [], 'restoring tabs hydrates cleanly');
  console.log(
    'Synced tabs: same-key groups switch together, the choice survives a reload and another page, is painted before hydration and on a held-back response, label-less groups show their first tab, twin labels stay selectable, an unlabelled tab keeps its own panel, a tab inside another component is plain content with no trigger, and unsynced groups keep their own.'
  );

  /**
   * What a reader sees while the response is still arriving. The page is
   * served by a stand-in that sends the HTML up to the second synced group's
   * Windows panel — the remembered one — and holds the rest; whatever Chromium
   * paints in that pause must already show the remembered tab, or nothing —
   * never the default one. A check after `load` cannot see this: by then every
   * script has run.
   *
   * The stand-in also gives every panel paragraph `visibility: visible`, which
   * is how the default panel showed through a group hidden by inherited
   * visibility (review of #202, round 2).
   */
  async function stagedFirstPaint() {
    const html = await (await fetch(`${demoOrigin}/docs/synced-tabs`)).text();
    let at = -1;
    for (let found = 0; found < 2; found++)
      at = html.indexOf('data-duxt-sync="os"', at + 1);
    const windows = html.indexOf('data-duxt-tab-panel="Windows"', at);
    assert.ok(
      at > 0 && windows > at,
      'the second os group has a Windows panel'
    );
    const split = html.lastIndexOf('<', windows);
    const escape =
      '<style>[data-duxt-tab-panel] p{visibility:visible}</style></head>';
    const head = html.slice(0, split).replace('</head>', escape);
    assert.ok(head.includes(escape), 'the stand-in page has a head');
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    const staged = createServer(async (request, response) => {
      if (request.url !== '/docs/synced-tabs') {
        response.statusCode = 404;
        response.end('<!doctype html><title>blank</title>');
        return;
      }
      response.setHeader('content-type', 'text/html; charset=utf-8');
      response.write(head);
      await released;
      response.end(html.slice(split));
    });
    await new Promise<void>((resolve) =>
      staged.listen(0, '127.0.0.1', resolve)
    );
    const address = staged.address();
    assert.ok(address && typeof address !== 'string');
    const stagedOrigin = `http://127.0.0.1:${address.port}`;
    try {
      // Storage is per origin: the stand-in's gets the pick the site has.
      const stored = await page.evaluate(() =>
        localStorage.getItem('duxt-tabs')
      );
      await page.goto(`${stagedOrigin}/blank`);
      await page.evaluate(
        (value) => localStorage.setItem('duxt-tabs', value ?? ''),
        stored
      );
      await page.route(`${stagedOrigin}/_nuxt/**`, (route) => route.abort());
      await page.goto(`${stagedOrigin}/docs/synced-tabs`, {
        waitUntil: 'commit'
      });
      await synced.nth(1).waitFor({ state: 'attached' });
      // Two frames: at least one rendering step has run on this markup.
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
          )
      );
      const opacity = (index: number) =>
        synced
          .nth(index)
          .evaluate((element) => getComputedStyle(element).opacity);
      assert.deepEqual(
        await showing(synced.nth(0)),
        ['Windows', 'Windows'],
        'the first paint of a slow response already shows the remembered tab'
      );
      assert.equal(
        await opacity(0),
        '1',
        'a complete group is shown while the rest of the page is still arriving'
      );
      assert.equal(
        await opacity(1),
        '0',
        'a group whose remembered panel has not arrived shows nothing, its default panel included'
      );
      // Invisible means unreachable too: the pending group is inert, so
      // neither a script nor the Tab key can put focus in it (round 3).
      const focusable = await synced.nth(1).evaluate((group) => {
        const tab = group.querySelector<HTMLElement>('[role="tab"]');
        tab?.focus();
        return {
          inert: group.hasAttribute('inert'),
          focused: !!tab && document.activeElement === tab
        };
      });
      assert.deepEqual(
        focusable,
        { inert: true, focused: false },
        'a pending group is out of the focus order until it is shown'
      );
      assert.equal(await synced.count(), 2, 'the tail is still held back');
      release();
      await page.waitForLoadState('load');
      assert.deepEqual(await showing(synced.nth(1)), ['Windows', 'Windows']);
      assert.equal(await opacity(1), '1', 'a completed group is shown');
      assert.equal(
        await synced.nth(1).evaluate((group) => group.hasAttribute('inert')),
        false,
        'a completed group is reachable again'
      );
      assert.deepEqual(await showing(synced.nth(2)), ['macOS', 'macOS']);
    } finally {
      release();
      await page.unroute(`${stagedOrigin}/_nuxt/**`);
      staged.closeAllConnections();
      await new Promise<void>((resolve) => staged.close(() => resolve()));
    }
    await page.goto(`${demoOrigin}/docs/synced-tabs`);
  }

  async function requestPage(path: string) {
    await page.goto(`${demoOrigin}${path}`);
    await hydrated(page);
    // The specification's servers remain unchanged; this test redirects only
    // this page's fetch to a local CORS server with observable stream closure.
    await page.evaluate((apiOrigin) => {
      const original = window.fetch;
      window.fetch = (input, init) => {
        const url = new URL(
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url,
          window.location.href
        );
        return url.pathname.includes('/echo') ||
          url.hostname === 'api.example.org'
          ? original(apiOrigin, init)
          : original(input, init);
      };
    }, apiOrigin);
    const form = page.locator('main form').first();
    const credentials = form.locator('input[type="password"]');
    if (await credentials.count())
      await credentials.first().fill('ephemeral-test-token');
    return form;
  }
  let form = await requestPage('/openapi/demo/echoconsignment');
  await form.getByRole('button', { name: 'Send', exact: true }).click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Response preview limited' })
    .waitFor();
  mode = 'stall';
  const stalled = requests;
  await form.getByRole('button', { name: 'Send', exact: true }).click();
  assert.ok(
    await eventually(() => requests > stalled),
    'Cancel test starts a real request'
  );
  await form.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByText('Request cancelled.', { exact: true }).waitFor();
  assert.ok(
    await eventually(() => disconnected > 0),
    'Cancel closes the stalled response stream'
  );
  await page.clock.install();
  await form.getByRole('button', { name: 'Send', exact: true }).click();
  await page.clock.fastForward(31_000);
  await page
    .getByText('The request timed out after 30 seconds.', { exact: true })
    .waitFor();
  await page.clock.resume();
  const before = disconnected;
  const beforeRequests = requests;
  await form.getByRole('button', { name: 'Send', exact: true }).click();
  await form.getByRole('button', { name: 'Cancel', exact: true }).waitFor();
  assert.ok(
    await eventually(() => requests > beforeRequests),
    'Navigation test starts a real request'
  );
  await page.goto(`${origin}/getting-started/installation`);
  await page.waitForFunction(() =>
    document.querySelector('h1')?.textContent?.includes('Installation')
  );
  assert.ok(
    await eventually(() => disconnected > before),
    'Navigation closes the request'
  );
  console.log(
    'OpenAPI: bounded response, cancellation, timeout and navigation cleanup passed.'
  );
  mode = 'large';
  form = await requestPage('/bruno/ping');
  await form.getByRole('button', { name: 'Send', exact: true }).click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Response preview limited' })
    .waitFor();
  console.log(
    'Bruno: the shared request lifecycle returns a bounded response.'
  );

  // Below `xl` the client is a drawer (#197): it opens, sends a real request
  // to `/echo` on this origin, closes, and closing aborts what it sent.
  const phone = await browser.newPage({
    viewport: { width: 412, height: 900 }
  });
  try {
    // The Bruno demo, because its `tryIt.baseUrl` is `/`: the one page kind
    // here whose requests really go to this origin's `/echo`.
    const operation = '/bruno/ping';
    await phone.goto(`${demoOrigin}${operation}`);
    await hydrated(phone);
    const drawer = phone.locator('[data-duxt-try-it-drawer]');
    const openDrawer = async () => {
      await phone
        .locator('[data-duxt-try-it-bar]')
        .getByRole('button', { name: 'Try it' })
        .click();
      await drawer.waitFor();
      const credentials = drawer.locator('input[type="password"]');
      if (await credentials.count())
        await credentials.first().fill('ephemeral-test-token');
    };
    await openDrawer();
    const echoed = phone.waitForResponse((response) =>
      new URL(response.url()).pathname.startsWith('/echo')
    );
    await drawer.getByRole('button', { name: 'Send', exact: true }).click();
    const echo = await echoed;
    assert.equal(
      new URL(echo.url()).origin,
      demoOrigin,
      'The drawer sends to /echo on its own origin'
    );
    await drawer
      .getByRole('tab', { name: 'Response', selected: true })
      .waitFor();
    await drawer
      .getByRole('status')
      .filter({ hasText: String(echo.status()) })
      .waitFor();
    await phone.keyboard.press('Escape');
    await drawer.waitFor({ state: 'detached' });

    await phone.evaluate((apiOrigin) => {
      const original = window.fetch;
      window.fetch = (input, init) =>
        new URL(
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url,
          window.location.href
        ).pathname.includes('/echo')
          ? original(apiOrigin, init)
          : original(input, init);
    }, apiOrigin);
    mode = 'stall';
    const beforeClose = disconnected;
    const sent = requests;
    await openDrawer();
    await drawer.getByRole('button', { name: 'Send', exact: true }).click();
    assert.ok(
      await eventually(() => requests > sent),
      'The drawer starts a real request'
    );
    await drawer.getByRole('button', { name: 'Cancel', exact: true }).waitFor();
    // Typed into the open drawer, to show a reopen does not get it back.
    const typed = drawer.locator('form input').first();
    assert.ok(await typed.count(), 'The drawer form has a field to type into');
    await typed.fill('retained-by-the-drawer');
    await phone.keyboard.press('Escape');
    // The client goes at the close itself, not after the dialog's 300 ms exit
    // animation: the drawer is still on screen while its form is already gone
    // (review of #212).
    await phone.waitForFunction(
      () => !document.querySelector('[data-duxt-try-it-drawer] form'),
      undefined,
      { timeout: 150 }
    );
    assert.ok(
      await eventually(() => disconnected > beforeClose),
      'Closing the drawer aborts its request'
    );
    // Reopened inside the exit animation, the drawer starts empty.
    await phone
      .locator('[data-duxt-try-it-bar]')
      .getByRole('button', { name: 'Try it' })
      .evaluate((button: HTMLElement) => button.click());
    await drawer.locator('form').waitFor();
    assert.notEqual(
      await drawer.locator('form input').first().inputValue(),
      'retained-by-the-drawer',
      'A reopened drawer keeps nothing typed before the close'
    );
    assert.equal(
      await drawer.getByRole('button', { name: 'Cancel', exact: true }).count(),
      0,
      'A reopened drawer has no request running'
    );
    await phone.keyboard.press('Escape');
    await drawer.waitFor({ state: 'detached' });

    // Widened into the inline layout mid-request, the portalled drawer closes
    // and its request ends; the inline client is what remains (review of #212).
    const beforeResize = disconnected;
    const resent = requests;
    await openDrawer();
    await drawer.getByRole('button', { name: 'Send', exact: true }).click();
    assert.ok(
      await eventually(() => requests > resent),
      'The drawer starts a real request before the resize'
    );
    await phone.setViewportSize({ width: 1440, height: 900 });
    await drawer.waitFor({ state: 'detached' });
    assert.ok(
      await eventually(() => disconnected > beforeResize),
      "Widening into the inline layout aborts the drawer's request"
    );
    assert.equal(
      await phone.locator('[role="dialog"]').count(),
      0,
      'No modal stays over the inline client'
    );
    await phone.setViewportSize({ width: 412, height: 900 });
    mode = 'large';
  } finally {
    await phone.close();
  }
  console.log(
    'Try-it drawer: opens, sends to /echo, closes, and closing or widening aborts.'
  );

  await checkEditionStartSidebar(page);
  const notice = page.locator('[data-duxt-edition-notice]');
  // A real counterpart carries no notice.
  await page.goto(`${origin}/php/guide/models`);
  await hydrated(page);
  await page
    .locator('[data-duxt-edition-switch]')
    .first()
    .getByRole('link', { name: 'Go', exact: true })
    .click();
  await page.waitForURL((url) => url.pathname === '/go/orm/models');
  await hydrated(page);
  assert.equal(await notice.count(), 0, 'A counterpart is not a fallback');
  console.log(
    'Editions: a counterpart, a fallback with its notice, and the start-page switch passed.'
  );

  // Edition-aware search (#198): on a PHP page a search stays in PHP, says
  // the other editions match too, and the toggle widens it to them.
  await page.goto(`${origin}/php/install`);
  await hydrated(page);
  await page.locator('button:visible', { hasText: 'Search' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog
    .locator('[data-duxt-search-chip]')
    .filter({ hasText: 'PHP' })
    .waitFor();
  await dialog.locator('input').first().fill('install');
  const options = dialog.getByRole('option');
  await options.filter({ hasText: 'PHP edition install' }).first().waitFor();
  await dialog.locator('[data-duxt-search-elsewhere]').waitFor();
  assert.match(
    (await dialog.locator('[data-duxt-search-elsewhere]').textContent()) ?? '',
    /Go \(\d+\)/,
    'The other editions are counted on one line'
  );
  assert.equal(
    await options.filter({ hasText: 'Install Go' }).count(),
    0,
    'Another edition is not mixed into the results'
  );
  await dialog.locator('[data-duxt-search-all]').click();
  await options.filter({ hasText: 'Install Go' }).first().waitFor();
  assert.equal(
    await dialog.locator('[data-duxt-search-all]').getAttribute('aria-pressed'),
    'true'
  );
  await page.keyboard.press('Escape');
  console.log(
    'Edition search: scoped to PHP, others counted, the toggle finds Go.'
  );
}

async function checkEditionStartSidebar(page: Page) {
  const column = page.locator('[data-duxt-sidebar-column]');
  const switcher = column.locator('[data-duxt-edition-switch]');
  const php = switcher.getByRole('link', { name: 'PHP', exact: true });

  await page.goto(`${origin}/rust`);
  await hydrated(page);
  await page
    .getByRole('heading', { name: 'Rust edition', exact: true })
    .waitFor();
  assert.ok(
    await php.isVisible(),
    'The Rust start page offers PHP in its sidebar'
  );
  const tree = column.locator('[data-duxt-sidebar-tree] ul').first();
  assert.equal(await tree.locator(':scope > li').count(), 1);
  assert.ok(await tree.getByText('Rust guide', { exact: true }).isVisible());
  assert.equal(await column.locator('[data-duxt-sidebar-group]').count(), 0);
  assert.equal(await column.locator('[data-duxt-section-picker]').count(), 0);
  await php.click();
  await page.waitForURL((url) => url.pathname === '/php');

  await page.goto(`${origin}/php/only-php`);
  await hydrated(page);
  assert.equal(await php.getAttribute('aria-current'), 'page');
  await switcher.getByRole('link', { name: /^Rust/ }).click();
  await page.waitForURL((url) => url.pathname === '/rust');
  const notice = page.locator('[data-duxt-edition-notice]');
  await notice.waitFor();
  assert.match(
    (await notice.textContent()) ?? '',
    /Only in PHP does not exist in the Rust edition/
  );
  assert.ok(
    await php.isVisible(),
    'The Rust fallback offers PHP in its sidebar'
  );
  await notice
    .getByRole('link', { name: 'Back to Only in PHP in PHP' })
    .click();
  await page.waitForURL((url) => url.pathname === '/php/only-php');
  await page
    .getByRole('heading', { name: 'Only in PHP', exact: true })
    .waitFor();
  assert.equal(await notice.count(), 0, 'The notice is gone on the way back');
}

async function checkAttributionLinks(origin: string) {
  for (const [url, href, target, rel] of [
    [`${origin}/checkout/writing/components`, '/', null, null],
    [`${origin}/de-DE/checkout/writing/components`, '/de-DE', null, null],
    [
      `${demoOrigin}/docs/nesting/harbour/arrival`,
      'https://duxt.app',
      '_blank',
      'noopener'
    ]
  ] as const) {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    assert.equal(response.status, 200, url);
    const document = JSDOM.fragment(await response.text());

    for (const selector of ['footer a', '[data-duxt-sidebar-foot] a']) {
      const links = [...document.querySelectorAll(selector)].filter((link) =>
        /duxt\s+v\d/.test(link.textContent ?? '')
      );
      const placement = `${url} ${selector}`;
      assert.equal(links.length, 1, `${placement} attribution count`);
      const [link] = links;
      assert.deepEqual(
        {
          href: link!.getAttribute('href'),
          target: link!.getAttribute('target'),
          rel: link!.getAttribute('rel')
        },
        { href, target, rel },
        `${placement} attribution link`
      );
    }
  }
}

/** The documentation checks, each with a page of its own. */
function documentationChecks(browser: Browser, origin: string): Checks {
  const within = async (check: (page: Page) => Promise<void>) => {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 }
    });
    try {
      await check(page);
    } finally {
      await page.close();
    }
  };
  return {
    checkBuiltMermaid: () => checkBuiltMermaid(origin),
    checkAttributionLinks: () => checkAttributionLinks(origin),
    checkLinksAndRedirects: () =>
      within(async (page) => {
        await checkArchivedDemoLinks(page, origin);
        await checkSectionRedirects(page, origin);
      }),
    checkReleasePages: () =>
      within((page) => checkReleasePages(page, origin, demoOrigin)),
    checkDemoPages: () =>
      within(async (page) => {
        await checkSinceBadges(page, demoOrigin);
        await checkCopyPage(page, demoOrigin);
        await page.setViewportSize({ width: 2048, height: 900 });
        await checkDocsPageInfo(page, demoOrigin);
      })
  };
}

async function checkBuiltMermaid(origin: string) {
  const route = '/checkout/writing/components';
  const response = await fetch(origin + route, {
    signal: AbortSignal.timeout(30_000)
  });
  assert.ok(response.ok, `${route} returned HTTP ${response.status}`);
  const document = JSDOM.fragment(await response.text());
  for (const theme of ['light', 'dark']) {
    const svg = document.querySelector(
      `article [data-mermaid-built] [data-mermaid-theme="${theme}"] svg`
    );
    assert.ok(
      svg?.textContent?.includes('resolveSources'),
      `SSR Mermaid SVG missing on ${route} in ${theme} mode`
    );
  }
}

async function checkArchivedDemoLinks(page: Page, origin: string) {
  const fewReleases = process.env.DUXT_DOCS_RELEASES === 'few';
  const navigation = `/${fewReleases ? 'v0.15.0' : '0.15.x'}/customization/navigation`;
  const archives: [string, string, string][] = [
    [navigation, 'demo', '/demo'],
    [`/de-DE${navigation}`, 'Demo', '/de-DE/demo']
  ];
  if (!fewReleases) {
    archives.push(['/0.13.x/add-ons/wiki', 'wiki demo', '/demo/wiki']);
  }
  for (const [from, label, to] of archives) {
    assert.equal((await page.goto(origin + from))?.status(), 200, from);
    const link = page
      .locator('article')
      .getByRole('link', { name: label, exact: true });
    assert.equal(await link.getAttribute('href'), to, from);
    const response = await fetch(origin + to, { redirect: 'manual' });
    assert.equal(response.status, 301, to);
    const target = new URL(response.headers.get('location') ?? '');
    assert.equal(target.origin, 'https://demo.duxt.page');
    assert.equal((await fetch(demoOrigin + target.pathname)).status, 200, to);
    await response.body?.cancel();
  }
}

async function checkSectionRedirects(page: Page, origin: string) {
  // The full build publishes release lines. Check each hop from a former
  // tag URL as well as the direct redirect from the published section.
  const release = process.env.DUXT_DOCS_RELEASES === 'few' ? 'v0.5.0' : '0.5.x';
  const versionedGuides = ['', '/de-DE'].flatMap((locale) => {
    const alias = `${locale}/v0.5.0/guides`;
    const section = `${locale}/${release}/guides`;
    const firstPage = `${section}/several-repositories`;
    return alias === section
      ? [[section, firstPage]]
      : [
          [alias, section],
          [section, firstPage]
        ];
  });
  for (const [from, to] of [
    ['/guides', '/sources/sources'],
    ['/de-DE/guides', '/de-DE/sources/sources'],
    ...versionedGuides,
    ['/checkout/contributing', '/checkout/contributing/development'],
    ['/de-DE/checkout/contributing', '/de-DE/checkout/contributing/development']
  ]) {
    const response = await fetch(origin + from, { redirect: 'manual' });
    assert.equal(response.status, 301, from);
    assert.equal(response.headers.get('location'), to, from);
  }

  await page.goto(`${demoOrigin}/docs/nesting/harbour/arrival`);
  await hydrated(page);
  assert.equal(
    await page.getByRole('link', { name: 'Open Ridge' }).getAttribute('href'),
    '/docs/nesting/ridge/path'
  );
  let documentRequests = 0;
  page.on('request', (request) => {
    if (request.resourceType() === 'document') documentRequests++;
  });
  const link = page.getByRole('link', {
    name: 'Open the versioned section URL'
  });
  assert.equal(
    await link.getAttribute('href'),
    '/docs/v2.x/nesting?from=fixture#arrival'
  );
  await link.click();
  await page.waitForURL(
    `${demoOrigin}/docs/v2.x/nesting/harbour/arrival?from=fixture#arrival`
  );
  await hydrated(page);
  assert.equal(
    documentRequests,
    0,
    'The section link keeps the current document'
  );
}

async function checkDemoNavigation(browser: Browser) {
  const page = await browser.newPage({
    locale: 'en-GB',
    viewport: { width: 1280, height: 800 }
  });
  const layouts = [
    { columns: 4, maxWidth: 960 },
    { columns: 3, maxWidth: 720 },
    { columns: 6, maxWidth: 1408 },
    { columns: 4, maxWidth: 960 }
  ];
  const locales = [
    ['/', ['Mega columns', 'Mega grid', 'Mega panel', 'Mega images']],
    ['/de-DE', ['Mega-Spalten', 'Mega-Raster', 'Mega-Panel', 'Mega-Bilder']],
    [
      '/es-ES',
      ['Mega columnas', 'Mega rejilla', 'Mega panel', 'Mega imágenes']
    ],
    ['/fr-FR', ['Méga colonnes', 'Méga grille', 'Méga panneau', 'Méga images']],
    ['/pt-PT', ['Mega colunas', 'Mega grelha', 'Mega painel', 'Mega imagens']]
  ] as const;
  const header = page.locator('header').first();
  const navbar = header.locator('nav');
  const menu = page.getByRole('menu');
  const go = async (path: string) => {
    await page.context().clearCookies();
    await page.goto(demoOrigin + path, { waitUntil: 'domcontentloaded' });
    await hydrated(page);
    await page.evaluate(() => document.fonts.ready);
  };
  const checkPanels = async (
    labels: readonly string[],
    input: 'pointer' | 'keyboard'
  ) => {
    for (const [index, label] of labels.entries()) {
      const trigger = navbar.getByRole('button', {
        name: label,
        exact: true,
        includeHidden: true
      });
      assert.equal(
        await trigger.count(),
        1,
        `${page.url()}: ${label} has a direct header trigger`
      );
      if (input === 'keyboard') {
        await trigger.press('Enter');
      } else {
        await trigger.click();
      }

      assert.equal(await trigger.getAttribute('aria-expanded'), 'true', label);
      const group = menu.getByRole('group').first();
      await group.waitFor();
      const geometry = await group.evaluate(async (element) => {
        const grid = element.parentElement!;
        const panel = grid.closest<HTMLElement>('[role="menu"]')!;
        await Promise.all(
          panel.getAnimations().map((animation) => animation.finished)
        );
        const { left, right, width } = panel.getBoundingClientRect();
        return {
          centre: (left + right) / 2,
          width,
          viewport: document.documentElement.clientWidth,
          pageWidth: document.documentElement.scrollWidth,
          panelOverflow: panel.scrollWidth - panel.clientWidth,
          columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length
        };
      });
      const { columns, maxWidth } = layouts[index]!;
      assert.equal(
        geometry.columns,
        columns,
        `${label} renders a ${columns}-column grid`
      );
      assert.ok(
        Math.abs(geometry.width - Math.min(geometry.viewport - 32, maxWidth)) <=
          1,
        `${label} panel width (${geometry.width}px)`
      );
      assert.ok(
        Math.abs(geometry.centre - geometry.viewport / 2) <= 1,
        `${label} panel is centred`
      );
      assert.ok(
        geometry.pageWidth <= geometry.viewport,
        `${label} does not overflow the page`
      );
      assert.equal(geometry.panelOverflow, 0, `${label} fits inside its panel`);

      await page.keyboard.press('Escape');
      await menu.waitFor({ state: 'hidden' });
      if (input === 'keyboard') {
        assert.ok(
          await trigger.evaluate(
            (element) => document.activeElement === element
          ),
          `${label} restores focus`
        );
      }
    }
  };

  for (const width of [1024, 1056]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [path, labels] of locales) {
      await go(path);
      const controls = await header
        .locator('a[href], button')
        .evaluateAll((elements) =>
          elements
            .filter((element) => element.checkVisibility())
            .map((element) => {
              const { left, right, top, bottom } =
                element.getBoundingClientRect();
              return {
                name: (
                  element.getAttribute('aria-label') ??
                  element.textContent ??
                  ''
                ).trim(),
                left,
                right,
                top,
                bottom
              };
            })
        );
      for (const [index, control] of controls.entries()) {
        assert.ok(
          control.left >= 0 && control.right <= width,
          `${path} at ${width}px: ${control.name} fits in the header (${control.left}–${control.right})`
        );
        for (const other of controls.slice(index + 1)) {
          assert.ok(
            control.right <= other.left ||
              other.right <= control.left ||
              control.bottom <= other.top ||
              other.bottom <= control.top,
            `${path} at ${width}px: ${control.name} (${control.left}–${control.right}) and ${other.name} (${other.left}–${other.right}) do not overlap`
          );
        }
      }
      await checkPanels(labels, 'pointer');
    }
  }

  await page.setViewportSize({ width: 1600, height: 900 });
  for (const [path, labels] of locales.slice(0, 2)) {
    await go(path);
    await checkPanels(labels, 'pointer');
    await checkPanels(labels, 'keyboard');
  }

  // Later columns repeat these destinations, so the previews are looked up in
  // the first group only.
  const highlights = menu.getByRole('group').first();
  const openHighlights = async () => {
    await go('/docs');
    await navbar
      .getByRole('button', { name: 'Mega columns', exact: true })
      .click();
    await highlights.waitFor();
  };
  const previews = [
    ['/openapi', 'OpenAPI', 'A reference built from a spec'],
    ['/wiki', 'Wiki', 'Pages that link each other']
  ] as const;
  for (const width of [1024, 1440, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await openHighlights();
    const sources = new Set<string>();
    for (const [path, title, description] of previews) {
      const name = `${title} preview at ${width}px`;
      const link = highlights.locator(`a[href="${path}"]`);
      const image = link.locator('img');
      await image.scrollIntoViewIfNeeded();
      const source = await image.evaluate(
        (element: HTMLImageElement) => element.src
      );
      const response = await page.request.get(source);
      assert.equal(response.status(), 200, `${name}: ${source} loads`);
      sources.add(source);
      const drawn = await image.evaluate(async (element: HTMLImageElement) => {
        const decoded = await element.decode().then(
          () => true,
          () => false
        );
        const { naturalWidth, naturalHeight, clientWidth, clientHeight } =
          element;
        const style = getComputedStyle(element);
        const width =
          clientWidth -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight);
        const height =
          clientHeight -
          parseFloat(style.paddingTop) -
          parseFloat(style.paddingBottom);
        const scale = Math.min(width / naturalWidth, height / naturalHeight);
        return {
          decoded,
          naturalWidth,
          naturalHeight,
          filled: Math.min(
            (naturalWidth * scale) / width,
            (naturalHeight * scale) / height
          )
        };
      });
      assert.ok(
        drawn.decoded && drawn.naturalWidth > 0 && drawn.naturalHeight > 0,
        `${name} decodes: ${JSON.stringify(drawn)}`
      );
      // `object-contain` shrinks a wide image to a sliver of the square tile.
      assert.ok(
        drawn.filled >= 0.9,
        `${name} fills its tile: ${JSON.stringify(drawn)}`
      );
      const linkBox = await link.boundingBox();
      const imageBox = await image.boundingBox();
      assert.ok(linkBox && imageBox, `${name} is visible`);
      for (const text of [title, description]) {
        const box = await link.getByText(text, { exact: true }).boundingBox();
        assert.ok(
          box &&
            box.width > 0 &&
            box.x >= imageBox.x + imageBox.width &&
            box.x + box.width <= linkBox.x + linkBox.width + 1 &&
            box.y + box.height <= linkBox.y + linkBox.height + 1,
          `${name}: "${text}" is readable beside the image`
        );
      }
    }
    assert.equal(
      sources.size,
      previews.length,
      `The previews differ at ${width}px`
    );
  }
  for (const [path] of previews) {
    await openHighlights();
    await highlights.locator(`a[href="${path}"]`).click();
    await page.waitForURL(demoOrigin + path);
  }

  await go('/');
  const dropdown = navbar.getByRole('button', { name: 'Menu', exact: true });
  await dropdown.click();
  for (const area of [
    '/docs',
    '/openapi',
    '/bruno',
    '/wiki',
    '/changelog',
    '/terraform',
    '/showcase',
    '/docs/images',
    '/docs/diagrams'
  ]) {
    await menu.locator(`a[href="${area}"][role="menuitem"]`).waitFor();
  }
  for (const name of ['Nested menu', 'API', 'Examples']) {
    await page.getByRole('menuitem', { name, exact: true }).press('ArrowRight');
  }
  await page
    .getByRole('menuitem', { name: 'Echo consignment', exact: true })
    .click();
  await page.waitForURL(`${demoOrigin}/openapi/demo/echoconsignment`);

  await go('/');
  await dropdown.click();
  await menu.getByRole('menuitem', { name: 'Images', exact: true }).click();
  await page.waitForURL(`${demoOrigin}/docs/images`);

  await page.setViewportSize({ width: 412, height: 900 });
  await go('/');
  await header
    .getByRole('button', { name: 'Open navigation', exact: true })
    .click();
  const sheet = page.getByRole('dialog');
  const back = sheet.getByRole('button', { name: 'Back', exact: true });
  for (const [index, label] of locales[0][1].entries()) {
    const trigger = sheet.getByRole('button', {
      name: label,
      exact: true,
      includeHidden: true
    });
    await trigger.click();
    await sheet.locator('a[href="/openapi"]').first().waitFor();
    if (index !== 1) {
      await sheet.getByText('API', { exact: true }).waitFor();
    }
    await back.click();
    await back.waitFor({ state: 'hidden' });
    assert.ok(
      await trigger.evaluate((element) => document.activeElement === element),
      `${label} restores focus in the mobile sheet`
    );
  }
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'hidden' });
  await page.close();

  console.log(
    'Demo navigation (#567): all four mega menus open from the header and mobile sheet; desktop panels fit in five locales, the Mega columns previews load and fill their tiles, and Menu keeps its links and nested submenu.'
  );
}
