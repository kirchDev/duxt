import { checkWikiFixtures, WIKI_ROUTES } from './wiki-fixture.ts';
import { WIKI_DEMO_ROUTES } from './wiki-demo.ts';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { chromium, type Browser } from 'playwright-core';
import { browserPath, missingBrowser, hydrated } from './browser.ts';
import { startBuiltServer } from './built-server.ts';

const executablePath = browserPath();
if (!executablePath) throw new Error(missingBrowser('check:interactive'));
const origin = 'http://127.0.0.1:3137';
const server = startBuiltServer({ port: 3137, origin });
let browser: Browser | undefined;
let mode: 'large' | 'stall' = 'large';
let disconnected = 0;
let requests = 0;
// The test server observes a request or a closed stream asynchronously, after
// the page has already redrawn, so a counter is polled rather than read once.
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
  const page = await browser.newPage();
  await new Promise<void>((resolve, reject) => {
    api.once('error', reject);
    api.listen(0, '127.0.0.1', resolve);
  });
  const address = api.address();
  assert.ok(address && typeof address !== 'string');
  const apiOrigin = `http://127.0.0.1:${address.port}`;
  await server.ready();
  await checkWikiFixtures(origin);
  for (const route of WIKI_ROUTES) {
    await page.goto(`${origin}${route}`);
    await hydrated(page);
    if (route === '/wiki') {
      await page
        .getByRole('button', { name: 'Show wiki sidebar', exact: true })
        .click();
      await page.locator('[data-wiki-sidebar]').waitFor();
      await page
        .getByRole('button', { name: 'Hide wiki sidebar', exact: true })
        .click();
      assert.equal(await page.locator('[data-wiki-sidebar]').count(), 0);
      const contents = page.locator('[data-wiki-toc]');
      const summary = contents.locator('summary');
      await summary.focus();
      await page.keyboard.press('Enter');
      assert.equal(await contents.getAttribute('open'), null);
      await page.keyboard.press('Enter');
      assert.notEqual(await contents.getAttribute('open'), null);
      await contents.locator('a[href="#history"]').click();
      assert.equal(new URL(page.url()).hash, '#history');
    }
  }
  for (const route of WIKI_DEMO_ROUTES) {
    const response = await page.goto(`${origin}${route}`);
    assert.equal(response?.status(), 200, `${route}: demo page renders`);
    await hydrated(page);
    await page.locator('[data-wiki-article]').waitFor();
    if (route === '/demo/wiki/lumen-harbour') {
      const contents = page.locator('[data-wiki-toc]');
      await contents.locator('summary').focus();
      await page.keyboard.press('Enter');
      assert.equal(await contents.getAttribute('open'), null);
      await page.keyboard.press('Enter');
      assert.notEqual(await contents.getAttribute('open'), null);
      await contents.locator('a[href="#arrival"]').click();
      assert.equal(new URL(page.url()).hash, '#arrival');
    } else {
      await page
        .locator('[data-wiki-category] a[href="/demo/wiki/crown-light"]')
        .click();
      await hydrated(page);
      await page.locator('[data-infobox]').waitFor();
      assert.equal(new URL(page.url()).pathname, '/demo/wiki/crown-light');
    }
  }
  await page.goto(`${origin}/de-DE/demo/wiki`);
  await hydrated(page);
  const harbour = page
    .locator('main .typeset p a[href="/de-DE/demo/wiki/lumen-harbour"]')
    .first();
  assert.equal(
    await harbour.getAttribute('href'),
    '/de-DE/demo/wiki/lumen-harbour'
  );
  await harbour.click();
  await page.waitForURL(
    (url) => url.pathname === '/de-DE/demo/wiki/lumen-harbour'
  );
  await hydrated(page);
  assert.equal(new URL(page.url()).pathname, '/de-DE/demo/wiki/lumen-harbour');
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
    'Wiki demo: inline contents keyboard controls, category navigation and authored German link to visible English fallback passed.'
  );
  await page.goto(`${origin}/demo/diagrams`);
  await hydrated(page);
  await page.waitForFunction(
    () =>
      document.querySelectorAll('[data-diagram-demo] svg[id^="duxt-mermaid-"]')
        .length === 3
  );
  const ids = await page
    .locator('[data-diagram-demo] svg[id^="duxt-mermaid-"]')
    .evaluateAll((nodes) => nodes.map((node) => node.id));
  assert.equal(new Set(ids).size, 3);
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
  await diagram.locator('div.whitespace-pre').waitFor({ state: 'visible' });
  assert.equal(await diagram.locator('svg').count(), 0);
  assert.match((await diagram.textContent()) ?? '', /invalid diagram syntax/);
  console.log(
    'Mermaid: multiple instances, reactive source, overlapping themes, mathematical labels and authored error fallback passed.'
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
  await page.goto(`${origin}/demo/synced-tabs`);
  await hydrated(page);
  assert.equal(await synced.count(), 3, 'three groups synced on os');
  assert.deepEqual(await showing(synced.nth(0)), ['macOS', 'macOS']);
  await synced.nth(0).getByRole('tab', { name: 'Windows' }).click();
  assert.deepEqual(await showing(synced.nth(0)), ['Windows', 'Windows']);
  assert.deepEqual(
    await showing(synced.nth(1)),
    ['Windows', 'Windows'],
    'switching one group switches the other group on the same key'
  );
  assert.deepEqual(
    await showing(synced.nth(2)),
    ['macOS', 'macOS'],
    'a group without the remembered label keeps its first tab'
  );
  assert.deepEqual(
    await showing(unsynced.first()),
    ['macOS', 'macOS'],
    'a group without sync is left alone'
  );
  await managers.getByRole('button', { name: 'bun' }).click();
  assert.deepEqual(await showing(managers), ['bun', 'bun']);
  // The first paint, with the app held back: only the server's markup and the
  // boot script run, so the remembered tab here is not Vue's doing.
  await page.route('**/_nuxt/**', (route) => route.abort());
  await page.goto(`${origin}/demo/synced-tabs`, { waitUntil: 'load' });
  assert.deepEqual(
    await showing(synced.nth(1)),
    ['Windows', 'Windows'],
    'the first paint already shows the remembered tab'
  );
  assert.deepEqual(await showing(synced.nth(2)), ['macOS', 'macOS']);
  assert.deepEqual(await showing(managers), ['bun', 'bun']);
  await page.unroute('**/_nuxt/**');
  await page.reload();
  await hydrated(page);
  for (const index of [0, 1])
    assert.deepEqual(
      await showing(synced.nth(index)),
      ['Windows', 'Windows'],
      'a reload keeps the choice'
    );
  assert.deepEqual(await showing(unsynced.first()), ['macOS', 'macOS']);
  await page.goto(`${origin}/demo/v2.x/synced-tabs`);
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
    'Synced tabs: same-key groups switch together, the choice survives a reload and another page, is painted before hydration, and unsynced or label-less groups keep their own.'
  );

  async function requestPage(path: string) {
    await page.goto(`${origin}${path}`);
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
        return url.pathname.includes('/demo/echo') ||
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
  let form = await requestPage('/demo/openapi/demo/echoconsignment');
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
  await page.goto(`${origin}/getting-started`);
  await page.waitForFunction(() =>
    document.querySelector('h1')?.textContent?.includes('Introduction')
  );
  assert.ok(
    await eventually(() => disconnected > before),
    'Navigation closes the request'
  );
  console.log(
    'OpenAPI: bounded response, cancellation, timeout and navigation cleanup passed.'
  );
  mode = 'large';
  form = await requestPage('/demo/bruno/ping');
  await form.getByRole('button', { name: 'Send', exact: true }).click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Response preview limited' })
    .waitFor();
  console.log(
    'Bruno: the shared request lifecycle returns a bounded response.'
  );
} catch (error) {
  if (server.stderr().trim())
    console.error(server.stderr().trim().slice(-4000));
  throw error;
} finally {
  try {
    await browser?.close();
  } finally {
    await server.stop();
    api.closeAllConnections();
    await new Promise<void>((resolve) => api.close(() => resolve()));
  }
}
