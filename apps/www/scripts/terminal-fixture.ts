import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { hydrated, withClipboard } from './browser.ts';

export const TERMINAL_ROUTE = '/page-types/terminal';
export const TERMINAL_LANDING = '/?fixture-landing=terminal';

const ASSETS = join(import.meta.dirname, '../.output/public/_nuxt');

/** The built files that hold the recording player or its stylesheet. */
function playerFiles(): string[] {
  const files = readdirSync(ASSETS).filter(
    (file) =>
      /\.(?:js|css)$/.test(file) &&
      readFileSync(join(ASSETS, file), 'utf8').includes('ap-term-symbols')
  );
  assert.ok(files.length, 'The build contains the recording player');
  assert.deepEqual(
    files.filter((file) => file.endsWith('.css')),
    [],
    'No page can load the player stylesheet'
  );
  return files;
}

const requestsOf = (page: Page) => {
  const urls: string[] = [];
  page.on('request', (request) => urls.push(request.url()));
  return urls;
};

const terminal = (page: Page, title: string) =>
  page.locator(`[data-duxt-terminal][aria-label="${title}"]`);
/** The window around a session, its bar included. */
const frame = (page: Page, title: string) =>
  page.locator('[data-duxt-window]', { has: terminal(page, title) });
const reaches = (page: Page, title: string, state: string) =>
  page
    .locator(`[data-duxt-terminal="${state}"][aria-label="${title}"]`)
    .waitFor({ timeout: 40_000 });

/** What the recording shows, from inside its shadow root. */
const recorded = (page: Page, title: string) =>
  terminal(page, title).evaluate((element) => {
    const root = [...element.querySelectorAll('*')].find(
      (child) => child.shadowRoot
    )?.shadowRoot;
    const text = root?.querySelector('.ap-term-text');
    const player = root?.querySelector('.ap-player');
    return {
      text: text?.textContent ?? '',
      covered: [...(root?.querySelectorAll('.ap-overlay') ?? [])].some(
        (overlay) => overlay.checkVisibility()
      ),
      background: player ? getComputedStyle(player).backgroundColor : '',
      focusable: root?.querySelectorAll('[tabindex], button, a').length
    };
  });

const opacity = (page: Page) =>
  page
    .locator('[data-duxt-terminal-session]')
    .first()
    .evaluate((element) => getComputedStyle(element).opacity);

/**
 * #263: written sessions and recordings, in a page and on the landing page.
 * Most of the time passes in playback, so three journeys go on side by side.
 */
export async function checkTerminals(browser: Browser, origin: string) {
  const player = playerFiles();

  // The finished session is in the HTML, and the Markdown says the same.
  const html = await (await fetch(`${origin}${TERMINAL_ROUTE}`)).text();
  for (const text of ['Anything else?', 'macOS, VS Code', '.gitignore written'])
    assert.ok(html.includes(text), `The HTML says "${text}"`);
  for (const file of player)
    assert.ok(!html.includes(file), 'The HTML asks for no recording player');
  const markdown = await (await fetch(`${origin}${TERMINAL_ROUTE}.md`)).text();
  assert.ok(
    markdown.includes(
      '```console [gitignore-sync]\n~/projects $ gitignore-sync init\nℹ Found: Node, Nuxt\n✔ Use them? Yes\n✔ Anything else? macOS, VS Code\n✔ .gitignore written\n```'
    ),
    markdown
  );
  assert.ok(
    markdown.includes('[forgemap, recorded](/fixture-assets/terminal.cast)')
  );

  // Without JavaScript: the text, and a link to the recording.
  const plain = await browser.newPage({ javaScriptEnabled: false });
  await plain.goto(`${origin}${TERMINAL_ROUTE}`);
  assert.ok(
    await plain.getByText('✔ Use them? Yes').isVisible(),
    'The finished session is visible without JavaScript'
  );
  assert.ok(
    await plain.locator('a[href="/fixture-assets/terminal.cast"]').isVisible(),
    'The recording is a link without JavaScript'
  );
  assert.equal(await opacity(plain), '1');
  await plain.close();

  await Promise.all([
    checkPlayback(browser, origin),
    checkBeforeScripts(browser, origin).then(() =>
      checkReservedRoom(browser, origin)
    ),
    checkTabs(browser, origin, player).then(() =>
      checkReducedMotion(browser, origin)
    )
  ]);
  console.log(
    'Terminals: playback, pause, copy, recordings, themes, reduced motion, tabs and exports passed.'
  );
}

async function checkBeforeScripts(browser: Browser, origin: string) {
  // Before the scripts run, the window is empty only where it will play.
  const modes = [
    ['no-preference', '0'],
    ['reduce', '1']
  ] as const;
  await Promise.all(
    modes.map(async ([reducedMotion, expected]) => {
      const early = await browser.newPage({ reducedMotion });
      await early.route(/\/_nuxt\/.*\.js/, (route) => route.abort());
      await early.goto(`${origin}${TERMINAL_ROUTE}`);
      assert.equal(await opacity(early), expected, `Motion: ${reducedMotion}`);
      // Scripts that never load must not hide the session for good.
      await early.waitForTimeout(8500);
      assert.equal(await opacity(early), '1');
      await early.close();
    })
  );
}

async function checkPlayback(browser: Browser, origin: string) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    permissions: ['clipboard-read', 'clipboard-write'],
    reducedMotion: 'no-preference',
    colorScheme: 'light'
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) errors.push(message.text());
  });

  // Playback of written steps: by itself, at one height, with a pause.
  await page.goto(`${origin}${TERMINAL_ROUTE}`);
  await hydrated(page);
  const written = terminal(page, 'gitignore-sync');
  const playback = written.locator('[data-duxt-terminal-playback]');
  await written.evaluate((element) => {
    element.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
  await reaches(page, 'gitignore-sync', 'playing');
  const height = async () => (await written.boundingBox())!.height;
  const before = await height();
  // This selected option only lasts 400 ms. A locator with increasing
  // polling intervals can miss the whole frame on a busy runner.
  await page.waitForFunction(
    (screen) =>
      [...screen.querySelectorAll('span')].some(
        (option) =>
          option.textContent === '❯ ◉ macOS' &&
          option.checkVisibility({ visibilityProperty: true }) &&
          option.getBoundingClientRect().height > 0 &&
          option.getBoundingClientRect().width > 0
      ),
    await playback.elementHandle({ timeout: 20_000 }),
    { polling: 'raf', timeout: 20_000 }
  );
  assert.equal(await height(), before, 'An open list does not move the page');
  const bar = frame(page, 'gitignore-sync');
  await bar.getByRole('button', { name: 'Pause' }).click();
  const paused = await playback.textContent();
  await page.waitForTimeout(1500);
  assert.equal(await playback.textContent(), paused, 'Pause holds the frame');
  await bar.getByRole('button', { name: 'Play', exact: true }).click();
  await reaches(page, 'gitignore-sync', 'ended');
  assert.equal(await playback.count(), 0, 'It ends on the finished session');
  assert.equal(await height(), before, 'The end has the same height');
  await withClipboard(async () => {
    await written.getByRole('button', { name: 'Copy command' }).click();
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      'gitignore-sync init'
    );
  });
  await bar.getByRole('button', { name: 'Replay' }).click();
  await reaches(page, 'gitignore-sync', 'playing');

  // The recording: the site's colours, nothing to tab into, no style outside.
  const recording = terminal(page, 'forgemap, recorded');
  await recording.scrollIntoViewIfNeeded();
  await reaches(page, 'forgemap, recorded', 'ended');
  const light = await recorded(page, 'forgemap, recorded');
  assert.match(light.text, /acme\/docs \$/);
  assert.equal(light.background, 'rgb(255, 255, 255)');
  assert.equal(light.focusable, 0, 'The player takes no focus');
  assert.equal(
    await page.evaluate(
      () =>
        [...document.styleSheets].flatMap((sheet) =>
          [...sheet.cssRules].filter((rule) => rule.cssText.includes('.ap-'))
        ).length
    ),
    0,
    'The player styles stay inside the recording'
  );
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForFunction(
    () => {
      const host = [
        ...document.querySelectorAll(
          '[aria-label="forgemap, recorded"] [aria-hidden]'
        )
      ].find((element) => element.shadowRoot);
      const element = host?.shadowRoot?.querySelector('.ap-player');
      return (
        element &&
        getComputedStyle(element).backgroundColor !== 'rgb(255, 255, 255)' &&
        host!.shadowRoot!.textContent?.includes('acme/docs $')
      );
    },
    undefined,
    { timeout: 10_000 }
  );

  // A recording that does not load leaves its link.
  const missing = terminal(page, 'Missing recording');
  await missing.scrollIntoViewIfNeeded();
  await reaches(page, 'Missing recording', 'ended');
  const link = missing.getByRole('link');
  assert.ok((await link.boundingBox())!.width > 100, 'The link is visible');

  assert.deepEqual(errors, [], 'No page error and no hydration mismatch');
  await context.close();
}

async function checkReservedRoom(browser: Browser, origin: string) {
  // Both transcripts reserve room on the server, including the short one in
  // a tall viewport. The spacer leaves the next band outside that viewport.
  const stillLanding = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 2560, height: 1271 }
  });
  const transcriptHeight = async (size: 'short' | 'long') => {
    await stillLanding.goto(`${origin}/?fixture-landing=terminal-${size}`);
    const pane = stillLanding.locator(
      '[aria-labelledby="duxt-demo"] [data-duxt-terminal]'
    );
    const { height, content } = await pane.evaluate((element) => ({
      height: element.clientHeight,
      content: element.scrollHeight
    }));
    assert.equal(
      height,
      content,
      `The ${size} transcript fits on the first render`
    );
    const band = stillLanding.getByRole('heading', {
      name: 'One line, and the folder is a site',
      exact: true
    });
    assert.ok(
      (await band.boundingBox())!.y >= 1271,
      'The showcase follows the first screen'
    );
    return height;
  };
  const shortHeight = await transcriptHeight('short');
  assert.ok(
    shortHeight > 90 && shortHeight < 160,
    `A short transcript reserves a compact pane (${shortHeight}px)`
  );
  assert.ok(
    (await transcriptHeight('long')) > shortHeight * 3,
    'A long transcript gets a taller pane'
  );
  await stillLanding.close();
}

async function checkTabs(browser: Browser, origin: string, player: string[]) {
  const loaded = (urls: string[]) =>
    urls.filter((url) => player.some((file) => url.endsWith(`/${file}`)));

  // Switching tabs changes the pane height. Playback within a tab keeps it.
  const landing = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'no-preference',
    colorScheme: 'light'
  });
  const urls = requestsOf(landing);
  await landing.goto(`${origin}${TERMINAL_LANDING}`);
  await hydrated(landing);
  const hero = landing.locator('[data-duxt-window]').first();
  await hero.scrollIntoViewIfNeeded();
  const heroHeight = async () => (await hero.boundingBox())!.height;
  const terminalHeight = await heroHeight();
  await reaches(landing, 'gitignore-sync', 'playing');
  assert.equal(
    await heroHeight(),
    terminalHeight,
    'Typing keeps the reserved window height'
  );
  await reaches(landing, 'gitignore-sync', 'ended');
  assert.equal(
    await heroHeight(),
    terminalHeight,
    'The complete transcript fits in the same window'
  );
  assert.equal(
    await landing.locator('iframe').count(),
    0,
    'No page is framed before its tab is opened'
  );
  await landing.getByRole('tab', { name: 'Guide' }).click();
  await landing.locator('iframe').waitFor();
  assert.equal(
    (await hero.locator('iframe').boundingBox())!.height,
    44 * 16,
    'A desktop browser pane uses the fixed frame height'
  );
  await landing.waitForLoadState('networkidle');
  assert.deepEqual(
    loaded(urls),
    [],
    'Neither steps nor a hidden recording load the player'
  );
  await landing.getByRole('tab', { name: 'Recording' }).click();
  const heroRecording = terminal(landing, 'Recording');
  await heroRecording.scrollIntoViewIfNeeded();
  await reaches(landing, 'Recording', 'playing');
  assert.equal(
    (await heroRecording.boundingBox())!.height,
    24 * 16,
    'A recording reserves its own fixed pane'
  );
  assert.ok(loaded(urls).length > 0, 'An opened recording loads the player');
  await reaches(landing, 'Recording', 'ended');
  await landing
    .getByRole('heading', { name: 'In a band' })
    .scrollIntoViewIfNeeded();
  await reaches(landing, 'In a band', 'ended');
  await landing.close();
  assert.match(
    await (await fetch(`${origin}/de-DE${TERMINAL_LANDING}`)).text(),
    /Gefunden: Node, Nuxt/
  );

  // On a phone the tabs stay where one of them is a terminal, only there.
  for (const [path, visible] of [
    [TERMINAL_LANDING, true],
    ['/', false]
  ] as const) {
    const phone = await browser.newPage({
      viewport: { width: 320, height: 700 }
    });
    await phone.goto(`${origin}${path}`);
    await hydrated(phone);
    assert.equal(
      await phone
        .locator('[data-duxt-window] [role=tablist]')
        .first()
        .isVisible(),
      visible,
      `${path}: tabs on a phone`
    );
    await phone.close();
  }
}

async function checkReducedMotion(browser: Browser, origin: string) {
  // Reduced motion: the end is there, and playing is the reader's choice.
  const calm = await browser.newPage({
    reducedMotion: 'reduce',
    viewport: { width: 1280, height: 800 }
  });
  await calm.goto(`${origin}${TERMINAL_ROUTE}`);
  await hydrated(calm);
  for (const title of ['gitignore-sync', 'forgemap, recorded']) {
    const states = await terminal(calm, title).evaluate(async (element) => {
      const seen = new Set([element.getAttribute('data-duxt-terminal')]);
      const observer = new MutationObserver(() =>
        seen.add(element.getAttribute('data-duxt-terminal'))
      );
      observer.observe(element, { attributes: true });
      element.scrollIntoView({ block: 'center' });
      await new Promise((resolve) => setTimeout(resolve, 2500));
      observer.disconnect();
      return [...seen];
    });
    assert.deepEqual(states, ['ended'], `${title} does not play by itself`);
  }
  const still = await recorded(calm, 'forgemap, recorded');
  assert.match(still.text, /acme\/docs \$/, 'A recording shows its end');
  assert.equal(still.covered, false, 'Nothing of the player covers it');
  await frame(calm, 'gitignore-sync')
    .getByRole('button', { name: 'Play', exact: true })
    .click();
  await reaches(calm, 'gitignore-sync', 'playing');
  await calm.close();
}
