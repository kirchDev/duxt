import assert from 'node:assert/strict';
import type { Browser, BrowserContextOptions, Page } from 'playwright-core';
import { hydrated, withClipboard } from './browser.ts';

const AGENTS = {
  macos:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  linux:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  windows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  android:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'
};

const COMMANDS: Record<string, string> = {
  npm: 'npm install --global acme',
  Homebrew: 'brew install acme',
  'Install script':
    'curl -fsSL https://example.com/acme/install.sh -o install.sh\nsh install.sh\nacme --version',
  Windows: 'winget install acme'
};

const hero = (page: Page) =>
  page
    .locator('section')
    .filter({ has: page.getByRole('heading', { level: 1 }) });
const group = (page: Page) =>
  hero(page).locator('[data-duxt-sync="fixture-install"]');
const select = (page: Page) => group(page).getByRole('combobox');

/** The label in the select and the command beside it, as a reader sees them. */
async function assertShown(page: Page, label: string, when: string) {
  assert.equal(
    (await select(page).innerText()).trim(),
    label,
    `${when}: the select names ${label}`
  );
  assert.equal(
    (
      await group(page).locator('[data-duxt-tab-panel]:visible').innerText()
    ).trim(),
    COMMANDS[label],
    `${when}: every line of the ${label} command is shown`
  );
}

/** Several install commands on the landing page (#266). */
export async function checkInstallChoice(browser: Browser, origin: string) {
  const landing = `${origin}/?fixture-landing=install`;
  const open = async (options: BrowserContextOptions) => {
    const context = await browser.newContext({ locale: 'en-GB', ...options });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('console', (message) => {
      if (/hydration/i.test(message.text())) errors.push(message.text());
    });
    return { context, page, errors };
  };

  const still = await open({
    userAgent: AGENTS.macos,
    javaScriptEnabled: false
  });
  await still.page.goto(landing);
  await assertShown(still.page, 'npm', 'Without JavaScript');
  await still.context.close();

  for (const [os, label] of [
    ['macos', 'Homebrew'],
    ['linux', 'Install script'],
    ['windows', 'Windows'],
    ['android', 'npm']
  ] as const) {
    const { context, page, errors } = await open({ userAgent: AGENTS[os] });
    // With the app's scripts held back, only the script in the head has run:
    // what it shows is what the first paint shows.
    await context.route('**/_nuxt/**/*.js', (route) => route.abort());
    await context.route('**/_nuxt/*.js', (route) => route.abort());
    await page.goto(landing);
    await assertShown(page, label, `${os}, before the app starts`);
    await context.unrouteAll();
    await page.goto(landing);
    await hydrated(page);
    await assertShown(page, label, `${os}, hydrated`);
    assert.deepEqual(errors, [], `${os}: the detected choice hydrates cleanly`);
    await context.close();
  }

  const { context, page, errors } = await open({
    userAgent: AGENTS.macos,
    permissions: ['clipboard-read', 'clipboard-write'],
    viewport: { width: 320, height: 800 }
  });
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  await page.goto(landing);
  await hydrated(page);

  // By keyboard: Homebrew is selected, the next one down is the script.
  await select(page).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('option', { name: 'Homebrew' }).waitFor();
  assert.equal(await page.getByRole('option').count(), 4);
  await page.keyboard.press('ArrowDown');
  // The list moves its focus a tick after the key.
  await page.locator('[role="option"]:focus', { hasText: 'script' }).waitFor();
  await page.keyboard.press('Enter');
  await page.getByRole('listbox').waitFor({ state: 'detached' });
  await assertShown(page, 'Install script', 'Picked by keyboard');
  await withClipboard(async () => {
    await group(page).getByRole('button', { name: 'Copy command' }).click();
    await group(page).getByRole('button', { name: 'Copied' }).waitFor();
    assert.equal(await copied(), COMMANDS['Install script']);
  });
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= 320, `The choice fits a phone: ${width}px`);

  await page.reload();
  await hydrated(page);
  await assertShown(page, 'Install script', 'The pick beats the detection');

  // One memory with the docs, in both directions.
  const docs = `${origin}/page-types/install-choice`;
  await select(page).click();
  await page.getByRole('option', { name: 'npm' }).click();
  await assertShown(page, 'npm', 'Picked by pointer');
  await page.goto(docs);
  await hydrated(page);
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  assert.equal(await tab('npm').getAttribute('aria-selected'), 'true');
  await tab('Homebrew').click();
  await page.goto(landing);
  await hydrated(page);
  await assertShown(page, 'Homebrew', 'Picked in the docs');

  // A pick the landing page does not offer leaves the detection in charge.
  await page.goto(docs);
  await hydrated(page);
  await tab('Cargo').click();
  await page.goto(landing);
  await hydrated(page);
  await assertShown(page, 'Homebrew', 'A pick only the docs have');
  assert.deepEqual(errors, [], 'A remembered choice hydrates cleanly');

  // A plain string has no select and is copied as before.
  await page.goto(`${origin}/?fixture-landing=command`);
  await hydrated(page);
  const plain = hero(page).getByRole('button', { name: 'Copy command' });
  assert.equal(
    await page.getByRole('combobox', { name: 'Install with' }).count(),
    0
  );
  const text = (await plain.locator('pre').innerText()).trim();
  await withClipboard(async () => {
    await plain.click();
    await hero(page).getByRole('button', { name: 'Copied' }).waitFor();
    assert.equal(text, 'npx acme init');
    assert.equal(await copied(), text);
  });

  // duxt.app's own: one per package manager, sharing the docs' pick.
  await page.goto(origin);
  await hydrated(page);
  const own = hero(page).locator('[data-duxt-sync="pm"]');
  assert.equal(
    await page.getByRole('combobox', { name: 'Install with' }).count(),
    1,
    'The landing page has one install selector in the hero'
  );
  assert.equal((await own.getByRole('combobox').innerText()).trim(), 'pnpm');
  await own.getByRole('combobox').click();
  assert.deepEqual(
    (await page.getByRole('option').allInnerTexts()).map((name) => name.trim()),
    ['pnpm', 'npm', 'yarn', 'bun']
  );
  const shownCommand = own.locator('[data-duxt-tab-panel]:visible');
  await page.getByRole('option', { name: 'npm', exact: true }).click();
  assert.equal(
    (await shownCommand.innerText()).trim(),
    'npm create nuxt@latest my-docs -- -t gh:kirchDev/duxt/starters/default'
  );
  await own.getByRole('combobox').click();
  await page.getByRole('option', { name: 'bun', exact: true }).click();
  assert.equal(
    (await shownCommand.innerText()).trim(),
    'bun create nuxt@latest my-docs -t gh:kirchDev/duxt/starters/default'
  );
  await page.goto(docs);
  await hydrated(page);
  assert.equal(
    (
      await page
        .locator('[data-duxt-sync="pm"] [data-duxt-tab-panel]:visible')
        .innerText()
    ).trim(),
    'bun add acme',
    'The manager picked on the landing page holds in the docs'
  );
  await context.close();
}
