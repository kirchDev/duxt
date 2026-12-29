import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import type { Browser, BrowserContext, Frame, Page } from 'playwright-core';
import { hydrated } from './browser.ts';
import { eventsIn, isPostHogKey, type Sent } from './posthog.ts';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

const VIDEOS = '/page-types/videos?fixture-consent';
const INSTALLATION = '/getting-started/installation';
// Not a prerendered page: the fixture reads its switches from the request.
const ANALYTICS = `${INSTALLATION}?fixture-posthog=consent`;
const SETTINGS = 'Cookie settings';

/** What every consent check opens, reads and asserts with. */
function consentTools(browser: Browser, origin: string) {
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
  const banner = (page: Page | Frame) => page.locator('[data-duxt-consent]');
  const button = (scope: ReturnType<typeof banner>, name: string) =>
    scope.getByRole('button', { name, exact: true });
  const footerSettings = (page: Page | Frame) =>
    page.locator('footer').getByRole('button', {
      name: SETTINGS,
      exact: true
    });
  const settings = async (page: Page | Frame) => {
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

  return {
    open,
    until,
    reload,
    banner,
    button,
    footerSettings,
    settings,
    postHogKeys,
    pageviews,
    settled,
    accessible,
    fits
  };
}

/** Videos: held back in the HTML already, and no banner for them alone. */
export async function checkConsentVideos(browser: Browser, origin: string) {
  const { open, until, reload, banner, button, settings, accessible, fits } =
    consentTools(browser, origin);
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

  const dialog = await settings(video);
  const toggle = (name: string) =>
    dialog.getByRole('switch', { name, exact: true });
  assert.equal(
    await toggle('YouTube').getAttribute('aria-checked'),
    'true',
    'The dialog shows the choice made at the video'
  );
  assert.equal(await toggle('Vimeo').getAttribute('aria-checked'), 'false');
  assert.deepEqual(
    await dialog
      .getByRole('switch')
      .evaluateAll((all) =>
        all.map((one) =>
          document
            .getElementById(one.getAttribute('aria-labelledby')!)
            ?.textContent?.trim()
        )
      ),
    ['YouTube', 'Vimeo'],
    'Each video service has one switch'
  );
  await fits(video);
  await accessible(video, '[role="dialog"]');
  await toggle('Vimeo').click();
  assert.equal(await toggle('Vimeo').getAttribute('aria-checked'), 'true');
  assert.equal(await held('vimeo').count(), 1, 'A switch counts once saved');
  await toggle('YouTube').focus();
  await video.keyboard.press('Space');
  await button(dialog, 'Save selection').click();
  await held('youtube').waitFor();
  await frame('vimeo').waitFor();
  assert.deepEqual(videos.problems, []);
  await videos.context.close();
  console.log(
    'Consent, videos: held back without a banner, asked in place and remembered by service.'
  );
}

/** A live window asks nothing itself and follows the answer around it. */
export async function checkConsentPreviews(browser: Browser, origin: string) {
  const { open, until, banner, button, settings, pageviews } = consentTools(
    browser,
    origin
  );

  // Load the same analytics fixture inside the real preview and as a page.
  // Only the latter should register PostHog and ask for consent.
  const preview = await open();
  const landing = await preview.tab('/');
  const guide = landing.locator('[aria-labelledby="duxt-demo"] iframe');
  await guide.scrollIntoViewIfNeeded();
  await guide.contentFrame().locator('main h1').waitFor();
  const frameGuide = await (await guide.elementHandle()).contentFrame();
  assert.ok(frameGuide);
  await frameGuide.goto(origin + ANALYTICS);
  await hydrated(frameGuide);
  await frameGuide
    .locator('footer')
    .getByRole('button', { name: SETTINGS })
    .click();
  const frameDialog = frameGuide.getByRole('dialog', { name: SETTINGS });
  await frameDialog.getByRole('switch', { name: 'YouTube' }).waitFor();
  assert.equal(
    await frameDialog.getByRole('switch', { name: 'PostHog' }).count(),
    0
  );
  assert.equal(await frameGuide.locator('[data-duxt-consent]').count(), 0);
  assert.deepEqual(preview.requests, []);
  await preview.context.close();

  // The showcase uses the same live window with PostHog still registered.
  const showcase = await open({}, (context) =>
    context.addInitScript(() => {
      if (window === window.top) return;
      const selector = '[data-duxt-consent]';
      new MutationObserver((changes) => {
        for (const { addedNodes } of changes) {
          for (const node of addedNodes) {
            if (
              node instanceof Element &&
              (node.matches(selector) || node.querySelector(selector))
            )
              document.documentElement.dataset.fixtureConsentPrompted = 'yes';
          }
        }
      }).observe(document, { childList: true, subtree: true });
    })
  );
  const outer = await showcase.tab(
    '/?fixture-preview-consent&fixture-posthog=consent'
  );
  await banner(outer).waitFor();
  const livePreview = async () => {
    await outer
      .getByRole('heading', { name: 'Consent preview fixture' })
      .scrollIntoViewIfNeeded();
    const liveWindow = outer.locator('iframe[title="Consent preview fixture"]');
    const frame = await (await liveWindow.elementHandle()).contentFrame();
    assert.ok(frame);
    await frame.waitForURL(`**${ANALYTICS}`);
    await hydrated(frame);
    return frame;
  };
  const embedded = await livePreview();
  const embeddedDialog = await settings(embedded);
  const embeddedPostHog = embeddedDialog.getByRole('switch', {
    name: 'PostHog'
  });
  assert.equal(await embeddedPostHog.getAttribute('aria-checked'), 'false');
  const neverAskedInPreview = async (frame = embedded) =>
    assert.ok(
      !(await frame
        .locator('html')
        .getAttribute('data-fixture-consent-prompted')),
      'An unanswered PostHog service opens no banner inside the live window, even briefly'
    );
  await neverAskedInPreview();
  await embeddedPostHog.press('Space');
  assert.equal(await embeddedPostHog.getAttribute('aria-checked'), 'true');
  await embeddedPostHog.press('Escape');
  await embeddedDialog.waitFor({ state: 'hidden' });
  assert.deepEqual(
    showcase.requests,
    [],
    'An unsaved choice loads no services'
  );
  assert.equal(
    await outer.evaluate(() => localStorage.getItem('duxt:consent')),
    null
  );

  await embedded
    .locator('main a[href$="/getting-started/configuration"]:visible')
    .last()
    .click();
  await embedded.waitForURL('**/getting-started/configuration');
  await neverAskedInPreview();
  await embedded.goto(origin + ANALYTICS);
  await hydrated(embedded);
  await neverAskedInPreview();

  await outer.evaluate((src) => {
    const frame = document.createElement('iframe');
    frame.title = 'Ordinary frame';
    frame.src = src;
    document.body.append(frame);
  }, ANALYTICS);
  const ordinary = outer.frameLocator('iframe[title="Ordinary frame"]');
  await ordinary.locator('[data-duxt-consent]').waitFor();
  await outer
    .locator('iframe[title="Ordinary frame"]')
    .evaluate((frame) => frame.remove());

  await button(banner(outer), 'Accept all').click();
  await settings(embedded);
  assert.equal(await embeddedPostHog.getAttribute('aria-checked'), 'true');
  await embedded.goto(embedded.url());
  await hydrated(embedded);
  await until(
    'The reloaded preview counts a page view with the saved yes',
    () => pageviews(showcase.sent).includes(INSTALLATION)
  );
  await neverAskedInPreview();
  const outerDialog = await settings(outer);
  const outerReloaded = outer.waitForEvent(
    'framenavigated',
    (frame) => frame === outer.mainFrame()
  );
  await button(outerDialog, 'Reject all').click();
  await outerReloaded;
  await hydrated(outer);
  const reloaded = await livePreview();
  const reloadedDialog = await settings(reloaded);
  assert.equal(
    await reloadedDialog
      .getByRole('switch', { name: 'PostHog' })
      .getAttribute('aria-checked'),
    'false'
  );
  await neverAskedInPreview(reloaded);
  await showcase.context.close();
  console.log(
    'Consent, live windows: no banner inside, and the answer given outside counts.'
  );
}

/** The longest words, over the footer they must leave readable. */
export async function checkConsentGerman(browser: Browser, origin: string) {
  const { open, until, banner, button, settled } = consentTools(
    browser,
    origin
  );

  const german = await open({
    locale: 'de-DE',
    colorScheme: 'dark',
    reducedMotion: 'reduce',
    viewport: { width: 390, height: 900 }
  });
  const de = await german.tab(`/de-DE${ANALYTICS}&fixture-container=90rem`);
  await banner(de).waitFor();
  const footer = de.locator('#duxt-main + footer');
  const lastLink = footer.getByRole('link').last();
  await until('The last footer link scrolls above the full-width banner', () =>
    lastLink.evaluate((link) => {
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: 'instant'
      });
      const bounds = link.getBoundingClientRect();
      const card = document
        .querySelector('[data-duxt-consent]')!
        .getBoundingClientRect();
      return (
        bounds.left < card.right &&
        card.left < bounds.right &&
        bounds.top >= 0 &&
        bounds.bottom <= card.top
      );
    })
  );

  await de.setViewportSize({ width: 1440, height: 900 });
  const row = (await footer.locator(':scope > div').boundingBox())!;
  const desktopCard = (await banner(de).boundingBox())!;
  assert.ok(
    row.x < desktopCard.x + desktopCard.width &&
      desktopCard.x < row.x + row.width,
    'The desktop card overlaps the footer horizontally'
  );
  const room = await footer.evaluate((element) => {
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: 'instant'
    });
    return (
      innerHeight - element.firstElementChild!.getBoundingClientRect().bottom
    );
  });
  assert.ok(
    Math.abs(room) <= 1,
    `The footer reaches the viewport bottom with the desktop card open (gap: ${room}px)`
  );

  // The longest German action used to wrap even on a wide screen.
  await button(banner(de), 'Einstellungen').click();
  const save = button(de.getByRole('dialog'), 'Auswahl speichern');
  await save.waitFor();
  await settled(de);
  assert.equal(
    await save.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getClientRects().length;
    }),
    1,
    'Auswahl speichern fits on one line'
  );
  await german.context.close();
  console.log(
    'Consent, German: the banner leaves the footer readable and its actions fit.'
  );
}

/**
 * `@kirchdev/duxt-consent` (#257): what asks, what stays off until the answer,
 * and what is gone after a withdrawal.
 */
export async function checkConsent(browser: Browser, origin: string) {
  const {
    open,
    until,
    banner,
    button,
    footerSettings,
    settings,
    postHogKeys,
    pageviews,
    settled,
    accessible,
    fits
  } = consentTools(browser, origin);

  // PostHog: the banner asks, and nothing happens before the answer.
  const reader = await open({ viewport: { width: 320, height: 640 } });
  const page = await reader.tab(ANALYTICS);
  await banner(page).waitFor();
  assert.ok(
    await footerSettings(page).isVisible(),
    'The footer offers Cookie settings while the PostHog banner is open'
  );
  await fits(page);
  const looks = async (buttons: ReturnType<Page['getByRole']>) => {
    await settled(page);
    return buttons.evaluateAll((elements) =>
      elements.map((element) => {
        const {
          color,
          backgroundColor,
          borderColor,
          font,
          boxShadow,
          borderRadius
        } = getComputedStyle(element);
        const { width, height, left, top } = element.getBoundingClientRect();
        const primary = document.createElement('span');
        primary.style.backgroundColor = 'var(--primary)';
        element.append(primary);
        const primaryColor = getComputedStyle(primary).backgroundColor;
        primary.remove();
        return {
          name: element.textContent?.trim(),
          left,
          top,
          primary: backgroundColor === primaryColor,
          pill: parseFloat(borderRadius) >= height / 2,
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
  const bannerButtons = banner(page).getByRole('button');
  const phone = await looks(bannerButtons);
  const mobileCard = (await banner(page).boundingBox())!;
  const pageRight = () =>
    page.evaluate(() => document.documentElement.getBoundingClientRect().right);
  assert.ok(
    mobileCard.x > 0 &&
      mobileCard.x <= 16 &&
      Math.abs(mobileCard.x * 2 + mobileCard.width - (await pageRight())) <= 1,
    'The mobile banner fills the width between equal margins'
  );
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await until(
    'The footer follows the page and its links clear the banner',
    () =>
      page.evaluate(() => {
        const main = document
          .querySelector('#duxt-main')!
          .getBoundingClientRect();
        const footer = document.querySelector('#duxt-main + footer')!;
        const row = footer.firstElementChild!.getBoundingClientRect();
        const card = document
          .querySelector('[data-duxt-consent]')!
          .getBoundingClientRect();
        return (
          Math.abs(row.top - main.bottom - 32) <= 1 &&
          row.bottom <= card.top &&
          Math.abs(footer.getBoundingClientRect().bottom - innerHeight) <= 1
        );
      })
  );

  assert.deepEqual(
    phone.map(({ name }) => name),
    ['Accept all', 'Reject all', 'Settings'],
    'Three answers and no close button'
  );
  assert.equal(new Set(phone.map(({ look }) => look)).size, 1);
  assert.ok(phone.every(({ primary, pill }) => primary && pill));
  assert.equal(new Set(phone.map(({ top }) => top)).size, 3);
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
  await page.setViewportSize({ width: 1440, height: 800 });
  const wideBanner = await looks(bannerButtons);
  assert.equal(new Set(wideBanner.map(({ look }) => look)).size, 1);
  assert.equal(new Set(wideBanner.map(({ top }) => top)).size, 1);
  assert.equal(new Set(wideBanner.map(({ left }) => left)).size, 3);
  assert.ok(wideBanner.every(({ primary, pill }) => primary && pill));
  const card = (await banner(page).boundingBox())!;
  const inset = (await pageRight()) - card.x - card.width;
  assert.ok(
    card.width <= 540 &&
      inset > 0 &&
      inset <= 24 &&
      Math.abs(800 - card.y - card.height - inset) <= 1,
    'The desktop banner is a compact card at the bottom right'
  );
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await accessible(page, '[data-duxt-consent]');
  }
  const bannerText = (await banner(page).textContent()) ?? '';
  assert.match(bannerText, /Statistics and External media/);
  assert.doesNotMatch(bannerText, /PostHog|YouTube|Vimeo/);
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

  await button(banner(page), 'Settings').click();
  let dialog = page.getByRole('dialog', { name: SETTINGS });
  const toggle = (name: string) =>
    dialog.getByRole('switch', { name, exact: true });
  await dialog.waitFor();
  const settingsLayout = async (
    presentation: 'dialog' | 'drawer',
    stacked: boolean
  ) => {
    await page.mouse.move(0, 0);
    await settled(page);
    const bounds = (await dialog.boundingBox())!;
    const width = await pageRight();
    const { height } = page.viewportSize()!;
    if (presentation === 'drawer') {
      assert.equal(
        await dialog.getAttribute('data-vaul-drawer-direction'),
        'bottom',
        'Mobile settings use the Vaul bottom drawer'
      );
      assert.ok(
        Math.abs(bounds.width - width) <= 1,
        'The drawer spans the viewport'
      );
      assert.ok(
        Math.abs(bounds.y + bounds.height - height) <= 1,
        'The drawer meets the bottom edge'
      );
    } else {
      assert.ok(
        bounds.x > 0 && Math.abs(bounds.x + bounds.width / 2 - width / 2) <= 1,
        'The desktop dialog is centred horizontally'
      );
      assert.ok(
        bounds.y > 0 &&
          Math.abs(bounds.y + bounds.height / 2 - height / 2) <= 1,
        'The desktop dialog is centred vertically'
      );
      assert.equal(await dialog.getAttribute('data-slot'), 'dialog-content');
      assert.ok(
        await dialog.locator('.duxt-consent-service').evaluateAll(
          (buttons) =>
            buttons.length > 0 &&
            buttons.every((button) => {
              const name = button
                .querySelector('[id^="duxt-consent-service-"]')!
                .getBoundingClientRect();
              const purpose = button
                .querySelector('[id^="duxt-consent-purpose-"]')!
                .getBoundingClientRect();
              return purpose.left > name.right && purpose.top < name.bottom;
            })
        ),
        'Each category follows its service on the same line'
      );
    }
    const actions = await looks(
      dialog.getByRole('button', {
        name: /^(Accept all|Reject all|Save selection)$/
      })
    );
    assert.deepEqual(
      actions.map(({ name }) => name),
      ['Accept all', 'Reject all', 'Save selection']
    );
    assert.equal(new Set(actions.map(({ look }) => look)).size, 1);
    assert.ok(actions.every(({ primary }) => primary));
    assert.equal(
      new Set(actions.map(({ left }) => left)).size,
      stacked ? 1 : 3
    );
    assert.equal(new Set(actions.map(({ top }) => top)).size, stacked ? 3 : 1);
    const spacing = await dialog
      .locator('.duxt-consent-settings')
      .evaluate((panel) => {
        const [intro, , list, footer] = [...panel.children].map((element) =>
          element.getBoundingClientRect()
        );
        const switches = [...panel.querySelectorAll('[role="switch"]')];
        return {
          introGap: list!.top - intro!.bottom,
          footerGap: footer!.top - list!.bottom,
          switchInsets: switches.map(
            (element) => list!.right - element.getBoundingClientRect().right
          )
        };
      });
    assert.ok(
      spacing.introGap >= 16,
      'The list has room below its introduction'
    );
    assert.equal(spacing.introGap, spacing.footerGap);
    assert.deepEqual(
      spacing.switchInsets,
      [17, 17, 17],
      'Every switch has a 16px inset inside the border'
    );
  };
  const checkSettingsThemes = async (
    presentation: 'dialog' | 'drawer',
    stacked: boolean
  ) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await page.waitForFunction(
        (scheme) => document.documentElement.classList.contains(scheme),
        colorScheme
      );
      await settingsLayout(presentation, stacked);
      await accessible(page, '[role="dialog"]');
    }
  };
  await checkSettingsThemes('dialog', false);
  await page.setViewportSize({ width: 768, height: 800 });
  await settingsLayout('dialog', false);
  await page.setViewportSize({ width: 1440, height: 800 });
  assert.equal(await dialog.getByRole('switch').count(), 3);
  for (const service of ['PostHog', 'YouTube', 'Vimeo'])
    assert.equal(
      await toggle(service).getAttribute('aria-checked'),
      'false',
      `${service} starts off`
    );

  const essential = dialog.getByRole('button', {
    name: /Strictly necessary.*Always active/
  });
  const posthog = dialog.getByRole('button', { name: /PostHog.*Statistics/ });
  const youtube = dialog.getByRole('button', {
    name: /YouTube.*External media/
  });
  for (const row of [essential, posthog, youtube])
    assert.equal(await row.getAttribute('aria-expanded'), 'false');
  assert.equal(
    await dialog.getByText('PostHog Inc. (USA)', { exact: true }).isVisible(),
    false
  );
  await essential.click();
  assert.equal(await essential.getAttribute('aria-expanded'), 'true');
  await dialog
    .getByText(/recently visited pages and read announcements/)
    .waitFor();
  await posthog.focus();
  await page.keyboard.press('Enter');
  assert.equal(await posthog.getAttribute('aria-expanded'), 'true');
  assert.equal(await youtube.getAttribute('aria-expanded'), 'false');
  await dialog.getByText('PostHog Inc. (USA)', { exact: true }).waitFor();
  const summary = dialog.getByText(
    /cookie \(up to 1 year\), browser storage \(until you delete it\)/
  );
  await summary.waitFor();
  assert.equal(
    await dialog.locator('code').count(),
    0,
    'Only storage summaries are shown'
  );
  await toggle('PostHog').click();
  assert.equal(
    await posthog.getAttribute('aria-expanded'),
    'true',
    'The switch leaves the row open'
  );
  await posthog.click();
  await summary.waitFor({ state: 'hidden' });
  assert.equal(
    await toggle('PostHog').getAttribute('aria-checked'),
    'true',
    'The row leaves the switch on'
  );
  await accessible(page, '[role="dialog"]');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await banner(page).count(), 1, 'Closing is no answer');

  await page.setViewportSize({ width: 412, height: 800 });
  await button(banner(page), 'Settings').click();
  await dialog.waitFor();
  await checkSettingsThemes('drawer', true);
  assert.equal(
    await toggle('PostHog').getAttribute('aria-checked'),
    'false',
    'Closing discards unsaved changes'
  );
  await button(dialog, 'Close').click();
  await dialog.waitFor({ state: 'detached' });
  await until('Closing the drawer restores focus to Settings', () =>
    button(banner(page), 'Settings').evaluate(
      (element) => element === document.activeElement
    )
  );
  await button(banner(page), 'Accept all').click();
  await banner(page).waitFor({ state: 'detached' });
  assert.ok(
    await page.evaluate(() => {
      const footer = document.querySelector('#duxt-main + footer')!;
      return (
        footer.getBoundingClientRect().bottom ===
        footer.firstElementChild!.getBoundingClientRect().bottom
      );
    }),
    'Answering removes the space reserved below the footer links'
  );
  await page.setViewportSize({ width: 1440, height: 800 });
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
  await button(dialog, 'Reject all').click();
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
      /for: Statistics\./,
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
  await button(banner(page), 'Reject all').click();
  await until('A no after an expired yes deletes what was stored', async () =>
    postHogKeys(page).then(({ length }) => !length)
  );
  assert.deepEqual(reader.problems, []);
  await reader.context.close();
  console.log(
    'Consent, PostHog: equal answers, nothing before a yes, a withdrawal stops it in every tab and deletes what it stored.'
  );
}

/** An answer the browser gives, and one it cannot keep. */
export async function checkConsentSignals(browser: Browser, origin: string) {
  const { open, until, banner, button, settings, postHogKeys } = consentTools(
    browser,
    origin
  );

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
  const dialog = await settings(quiet);
  await dialog.getByRole('switch', { name: 'PostHog', exact: true }).click();
  await button(dialog, 'Save selection').click();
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
    'Consent, signals: Global Privacy Control is a no, and an answer that cannot be stored is none.'
  );
}
