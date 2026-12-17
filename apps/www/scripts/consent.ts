import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { hydrated } from './browser.ts';
import { eventsIn, isPostHogKey, type Sent } from './posthog.ts';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

const VIDEOS = '/page-types/videos?fixture-consent';
const INSTALLATION = '/getting-started/installation';
// Not a prerendered page: the fixture reads its switches from the request.
const ANALYTICS = `${INSTALLATION}?fixture-posthog=consent`;
const SETTINGS = 'Cookie settings';

/**
 * `@kirchdev/duxt-consent` (#257): what asks, what stays off until the answer,
 * and what is gone after a withdrawal.
 */
export async function checkConsent(browser: Browser, origin: string) {
  const open = async (
    options: Parameters<Browser['newContext']>[0] = {},
    prepare?: (context: BrowserContext) => Promise<unknown>
  ) => {
    const context = await browser.newContext(options);
    const sent: Sent[] = [];
    const requests: string[] = [];
    const problems: string[] = [];
    context.on('request', (request) => {
      if (/youtube|vimeo|posthog/.test(new URL(request.url()).hostname))
        requests.push(request.url());
      if (new URL(request.url()).pathname.startsWith('/posthog-fixture'))
        requests.push(request.url());
    });
    await context.route(
      ({ hostname }) => /youtube|vimeo|posthog/.test(hostname),
      (route) => route.fulfill({ contentType: 'text/html', body: 'video' })
    );
    await context.route('**/posthog-fixture/**', async (route) => {
      sent.push(...eventsIn(route.request().postData()));
      await route.fulfill({ json: { status: 1 } });
    });
    await prepare?.(context);
    const tab = async (path: string) => {
      const page = await context.newPage();
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('console', (message) => {
        if (/hydration/i.test(message.text())) problems.push(message.text());
      });
      await page.goto(`${origin}${path}`);
      await hydrated(page);
      return page;
    };
    return { context, tab, sent, requests, problems };
  };
  const until = async (what: string, met: () => boolean | Promise<boolean>) => {
    const deadline = Date.now() + 15_000;
    while (!(await met()) && Date.now() < deadline)
      await new Promise((resolve) => setTimeout(resolve, 50));
    assert.ok(await met(), what);
  };
  const reload = async (page: Page) => {
    await page.reload();
    await hydrated(page);
  };
  const banner = (page: Page) => page.locator('[data-duxt-consent]');
  const button = (scope: ReturnType<typeof banner>, name: string) =>
    scope.getByRole('button', { name, exact: true });
  const footerSettings = (page: Page) =>
    page.locator('footer').getByRole('button', {
      name: SETTINGS,
      exact: true
    });
  const settings = async (page: Page) => {
    await footerSettings(page).click();
    const dialog = page.getByRole('dialog', { name: SETTINGS });
    await dialog.waitFor();
    return dialog;
  };
  const stored = async (page: Page) => [
    ...(await page.context().cookies()).map(({ name }) => name),
    ...(await page.evaluate(() => [
      ...Object.keys(localStorage),
      ...Object.keys(sessionStorage)
    ]))
  ];
  const postHogKeys = async (page: Page) =>
    [...new Set(await stored(page))].filter(isPostHogKey).sort();
  const pageviews = (sent: Sent[]) =>
    sent
      .filter(({ event }) => event === '$pageview')
      .map(({ properties }) => properties.$pathname);
  /** A colour read during a transition is not the one the reader ends up with. */
  const settled = (page: Page) =>
    page.waitForFunction(() =>
      document
        .getAnimations()
        .every(({ playState }) => playState === 'finished')
    );
  const accessible = async (page: Page, selector: string) => {
    await settled(page);
    await page.addScriptTag({ path: axePath });
    const violations = await page.evaluate(async (selector) => {
      const { axe } = window as unknown as {
        axe: {
          run: (selector: string) => Promise<{
            violations: { id: string; nodes: { html: string }[] }[];
          }>;
        };
      };
      return (await axe.run(selector)).violations.map(
        ({ id, nodes }) => `${id}: ${nodes[0]?.html}`
      );
    }, selector);
    assert.deepEqual(violations, [], `${selector} is accessible`);
  };
  const fits = async (page: Page) =>
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth
      ),
      'Nothing scrolls sideways'
    );

  // Videos: held back in the HTML already, and no banner for them alone.
  const html = await (await fetch(`${origin}${VIDEOS}`)).text();
  assert.doesNotMatch(html, /<iframe[^>]+(?:youtube|vimeo)/);
  assert.match(html, /data-duxt-video-placeholder="youtube"/);
  assert.doesNotMatch(html, /data-duxt-consent/);

  const videos = await open({ viewport: { width: 320, height: 640 } });
  const video = await videos.tab(VIDEOS);
  const held = (provider: string) =>
    video.locator(`[data-duxt-video-placeholder="${provider}"]`);
  const frame = (provider: string) =>
    video.locator(`[data-duxt-video="${provider}"]`);
  await held('vimeo').scrollIntoViewIfNeeded();
  await held('youtube').scrollIntoViewIfNeeded();
  await video.waitForTimeout(1000);
  assert.deepEqual(videos.requests, [], 'A held video requests nothing');
  assert.equal(await banner(video).count(), 0, 'Videos open no banner');
  assert.ok(
    await held('vimeo')
      .locator('img')
      .evaluate((image: HTMLImageElement) => image.naturalWidth > 0),
    "The site's own image is shown"
  );
  await fits(video);
  await accessible(video, '[data-duxt-video-placeholder="youtube"]');

  await button(held('youtube'), 'Load this video').click();
  await until('The video loads after the click', () =>
    videos.requests.some(
      (url) => new URL(url).hostname === 'www.youtube-nocookie.com'
    )
  );
  assert.equal(
    await video.evaluate(() => document.activeElement?.tagName),
    'IFRAME',
    'The focus moves from the button to the video'
  );
  assert.equal(await held('vimeo').count(), 1, 'The other video stays held');
  await reload(video);
  assert.equal(await held('youtube').count(), 1, 'One click is for one time');

  await button(held('youtube'), 'Always allow YouTube').click();
  await frame('youtube').waitFor();
  await reload(video);
  await frame('youtube').waitFor();
  assert.equal(await held('vimeo').count(), 1, 'Vimeo was not allowed');

  let dialog = await settings(video);
  const toggle = (name: string) =>
    dialog.getByRole('switch', { name, exact: true });
  assert.equal(
    await toggle('YouTube').getAttribute('aria-checked'),
    'true',
    'The dialog shows the choice made at the video'
  );
  assert.equal(await toggle('Vimeo').getAttribute('aria-checked'), 'false');
  assert.equal(
    await toggle('External media').getAttribute('aria-checked'),
    'false'
  );
  await fits(video);
  await accessible(video, '[role="dialog"]');
  await toggle('External media').click();
  assert.equal(await toggle('Vimeo').getAttribute('aria-checked'), 'true');
  assert.equal(await held('vimeo').count(), 1, 'A switch counts once saved');
  await toggle('YouTube').focus();
  await video.keyboard.press('Space');
  await button(dialog, 'Save choice').click();
  await held('youtube').waitFor();
  await frame('vimeo').waitFor();
  assert.deepEqual(videos.problems, []);
  await videos.context.close();

  // PostHog: the banner asks, and nothing happens before the answer.
  const reader = await open({ viewport: { width: 320, height: 640 } });
  const page = await reader.tab(ANALYTICS);
  await banner(page).waitFor();
  assert.ok(
    await footerSettings(page).isVisible(),
    'The footer offers Cookie settings while the PostHog banner is open'
  );
  await fits(page);
  const looks = async () => {
    await settled(page);
    return banner(page)
      .getByRole('button')
      .evaluateAll((buttons) =>
        buttons.map((element) => {
          const { color, backgroundColor, borderColor, font, boxShadow } =
            getComputedStyle(element);
          const { width, height, left } = element.getBoundingClientRect();
          return {
            name: element.textContent?.trim(),
            left,
            look: [
              color,
              backgroundColor,
              borderColor,
              font,
              boxShadow,
              Math.round(width),
              Math.round(height)
            ].join(' ')
          };
        })
      );
  };
  const phone = await looks();
  assert.deepEqual(
    phone.map(({ name }) => name),
    ['Accept all', 'Only necessary', 'Choose'],
    'Three answers and no close button'
  );
  assert.equal(new Set(phone.map(({ look }) => look)).size, 1);
  assert.equal(new Set(phone.map(({ left }) => left)).size, 1, 'They stack');
  await page.locator('#__nuxt a').first().focus();
  await page.keyboard.press('Shift+Tab');
  assert.ok(
    await banner(page).evaluate((element) =>
      element.contains(document.activeElement)
    ),
    'The banner comes before the page for a keyboard'
  );
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.setViewportSize({ width: 1280, height: 800 });
  assert.equal(new Set((await looks()).map(({ look }) => look)).size, 1);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await accessible(page, '[data-duxt-consent]');
  }
  const bannerText = (await banner(page).textContent()) ?? '';
  assert.match(bannerText, /PostHog, YouTube,? and Vimeo/);
  assert.ok(
    bannerText.includes(`under “${SETTINGS}” at the bottom of the page`),
    'The banner points to the Cookie settings control in the footer'
  );
  assert.equal(
    await banner(page)
      .getByRole('link', { name: 'Privacy policy' })
      .getAttribute('href'),
    'https://kirch.dev/datenschutz'
  );
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  assert.ok(
    await page.evaluate(() => {
      const end = document.querySelector('footer')!.getBoundingClientRect();
      const top = document
        .querySelector('[data-duxt-consent]')!
        .getBoundingClientRect().top;
      return end.bottom <= top + 1;
    }),
    'The end of the page is not under the banner'
  );

  // The page works while the banner is open; what is done there is not sent.
  const search = async (term: string) => {
    await page.locator('button:visible', { hasText: 'Search' }).first().click();
    const box = page.getByRole('dialog');
    await box.locator('input').first().fill(term);
    await box.getByRole('option').first().waitFor();
  };
  const next = async () => {
    await page
      .locator('main a[href="/getting-started/configuration"]:visible')
      .last()
      .click();
    await page.waitForURL('**/getting-started/configuration**');
  };
  const searches = () =>
    page.evaluate(
      () =>
        (
          (window as unknown as { fixtureTracked?: string[] }).fixtureTracked ??
          []
        ).filter((name) => name === 'search').length
    );
  await search('install');
  await page.waitForTimeout(4000);
  const dropped = await searches();
  assert.ok(dropped > 0, 'duxt reported the search to the site itself');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  assert.deepEqual(reader.requests, [], 'Nothing loads before the answer');
  assert.deepEqual(await postHogKeys(page), []);

  await button(banner(page), 'Choose').click();
  dialog = page.getByRole('dialog', { name: SETTINGS });
  await dialog.waitFor();
  assert.deepEqual(
    await dialog
      .getByRole('switch')
      .evaluateAll((all) => all.map((one) => one.getAttribute('aria-checked'))),
    Array.from({ length: 5 }, () => 'false'),
    'Nothing is preselected'
  );
  await accessible(page, '[role="dialog"]');
  const listed = await dialog.locator('code').allTextContents();
  assert.match((await dialog.textContent()) ?? '', /PostHog Inc\./);
  assert.match((await dialog.textContent()) ?? '', /365 days/);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await banner(page).count(), 1, 'Closing is no answer');

  await button(banner(page), 'Accept all').click();
  await banner(page).waitFor({ state: 'detached' });
  await until('PostHog loads after the yes', async () =>
    Boolean((await postHogKeys(page)).length)
  );
  // Another word: the box keeps the last one, and the same is no new search.
  await search('configuration');
  await until('The search after the yes is reported', async () =>
    searches().then((count) => count > dropped)
  );
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await next();
  await until('The next page is counted', () =>
    pageviews(reader.sent).includes('/getting-started/configuration')
  );
  assert.deepEqual(
    pageviews(reader.sent),
    ['/getting-started/configuration'],
    'The page read before the yes is dropped'
  );
  const counted = () =>
    reader.sent.filter(({ event }) => event === 'duxt_search').length;
  await until('The search after the yes is sent', () => counted() > 0);
  assert.equal(
    counted(),
    (await searches()) - dropped,
    'The search before the yes is dropped'
  );
  const kept = await postHogKeys(page);
  assert.deepEqual(
    kept.filter((key) => !listed.includes(key)),
    [],
    'The dialog names everything PostHog stores'
  );

  // A second tab, and then the withdrawal in the first.
  const second = await reader.tab(ANALYTICS);
  await until('A remembered yes counts the first page', () =>
    pageviews(reader.sent).includes('/getting-started/installation')
  );
  assert.equal(await banner(second).count(), 0, 'The choice is remembered');
  await page.goto(`${origin}${ANALYTICS}`);
  await hydrated(page);
  await until('Both tabs run PostHog', async () =>
    page.evaluate(() => 'posthog' in window)
  );
  dialog = await settings(page);
  await button(dialog, 'Only necessary').click();
  for (const tab of [page, second]) {
    await until('The withdrawal reloads the page without PostHog', async () =>
      tab.evaluate(() => !('posthog' in window)).catch(() => false)
    );
    await hydrated(tab);
  }
  await page.waitForTimeout(1000);
  assert.deepEqual(await postHogKeys(page), [], 'What it stored is deleted');
  assert.deepEqual(await postHogKeys(second), []);
  await second.close();
  const before = reader.requests.length;
  await search('install');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await next();
  await page.waitForTimeout(4000);
  assert.equal(reader.requests.length, before, 'Nothing is sent any more');
  assert.equal(await banner(page).count(), 0, 'A no is remembered as well');

  // One unanswered service, then an answer that has run out.
  const rewrite = async (change: 'forget' | 'age') => {
    // Seed storage from the same origin with analytics off, so PostHog cannot
    // start a withdrawal reload while the fixture is being opened.
    await page.goto(`${origin}${INSTALLATION}`);
    await page.evaluate((change) => {
      const records = JSON.parse(localStorage.getItem('duxt:consent')!);
      if (change === 'forget') delete records.posthog;
      else records.posthog.at -= 366 * 86_400_000;
      localStorage.setItem('duxt:consent', JSON.stringify(records));
    }, change);
    await page.goto(`${origin}${ANALYTICS}`);
    await hydrated(page);
    await banner(page).waitFor();
    assert.match(
      (await banner(page).textContent()) ?? '',
      /this site uses PostHog\./,
      'Only the open question is asked'
    );
  };
  await rewrite('forget');
  await button(banner(page), 'Accept all').click();
  await banner(page).waitFor({ state: 'detached' });
  dialog = await settings(page);
  assert.equal(await toggle('PostHog').getAttribute('aria-checked'), 'true');
  assert.equal(
    await toggle('YouTube').getAttribute('aria-checked'),
    'false',
    'The earlier answers are kept'
  );
  await until('PostHog stores again', async () =>
    Boolean((await postHogKeys(page)).length)
  );
  await rewrite('age');
  await button(banner(page), 'Only necessary').click();
  await until('A no after an expired yes deletes what was stored', async () =>
    postHogKeys(page).then(({ length }) => !length)
  );
  assert.deepEqual(reader.problems, []);
  await reader.context.close();

  // Global Privacy Control is a no, until the reader says yes by themselves.
  const signal = await open({}, (context) =>
    context.addInitScript(() =>
      Object.defineProperty(navigator, 'globalPrivacyControl', { value: true })
    )
  );
  const quiet = await signal.tab(ANALYTICS);
  await quiet.waitForTimeout(2000);
  assert.equal(await banner(quiet).count(), 0, 'The signal answers the banner');
  assert.deepEqual(signal.requests, []);
  dialog = await settings(quiet);
  await toggle('PostHog').click();
  await button(dialog, 'Save choice').click();
  await until('The footer link still lets them agree', async () =>
    Boolean((await postHogKeys(quiet)).length)
  );
  await signal.context.close();

  // A choice that cannot be stored is no choice.
  const blocked = await open({}, (context) =>
    context.addInitScript(() => {
      const { setItem } = Storage.prototype;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'duxt:consent') throw new DOMException('full');
        setItem.call(this, key, value);
      };
    })
  );
  const full = await blocked.tab(ANALYTICS);
  await button(banner(full), 'Accept all').click();
  await banner(full).waitFor({ state: 'detached' });
  await full.waitForTimeout(2000);
  assert.deepEqual(blocked.requests, []);
  assert.deepEqual(await postHogKeys(full), []);
  assert.deepEqual(blocked.problems, []);
  await blocked.context.close();

  console.log(
    'Consent: equal answers, nothing before a yes, videos ask in place, a withdrawal stops PostHog in every tab and deletes what it stored.'
  );
}
