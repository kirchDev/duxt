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
  // #184: the overview leads the release sidebar, then every release newest
  // first by semantic version, labelled `vX.Y.Z` whether or not CHANGELOG.md
  // wrote the `v`.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${origin}/releases`);
  await hydrated(page);
  const releaseLinks = await page
    .getByRole('navigation', { name: 'Releases', exact: true })
    .locator('a')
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
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${origin}/getting-started`);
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
  await opened('Get started', 'Concepts');
  const concepts = group('/concepts').getByRole('button', {
    name: 'Concepts',
    exact: true
  });
  await concepts.click();
  assert.equal(await concepts.getAttribute('data-state'), 'open');
  // Arrival by a link inside another group opens that group, and only it.
  await group('/concepts').locator('a[href^="/concepts/"]').first().click();
  await page.waitForURL((url) => url.pathname.startsWith('/concepts/'));
  await opened('Concepts', 'Get started');
  // The back button is an arrival too.
  await page.goBack();
  await page.waitForURL((url) => url.pathname === '/getting-started');
  await opened('Get started', 'Concepts');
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
  // The other two shapes, in requests of their own: duxt.app itself uses
  // groups, and the fixture layer renders a request in another mode.
  await page.goto(`${origin}/getting-started?fixture-sidebar=picker`);
  await hydrated(page);
  const picker = page.locator('[data-duxt-section-picker]');
  await picker.waitFor();
  assert.equal(await page.locator('[data-duxt-sidebar-group]').count(), 0);
  await picker.click();
  await page.getByRole('menuitem', { name: 'Concepts', exact: true }).click();
  await page.waitForURL((url) => url.pathname.startsWith('/concepts'));
  await page.waitForFunction(() =>
    document
      .querySelector('[data-duxt-section-picker]')
      ?.textContent?.includes('Concepts')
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
  await page.goto(`${origin}/reference/configuration?fixture-sidebar=folders`);
  await hydrated(page);
  const top = '[data-duxt-sidebar] > div:last-child > div > ul > li';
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
    `${origin}/reference/composables/config-and-content/use-duxt-config?fixture-sidebar=folders-open`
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
  assert.equal(await folderState('Composables'), 'open');
  assert.equal(await folderState('Components'), 'closed');
  await folder('Components')
    .getByRole('button', { name: 'Components', exact: true })
    .click();
  await folder('Components').locator('a').first().click();
  await page.waitForURL((url) =>
    url.pathname.startsWith('/reference/components')
  );
  await page.waitForFunction(() => {
    const state = (name: string) =>
      [...document.querySelectorAll('[data-duxt-sidebar] button')]
        .find((button) => button.textContent?.trim() === name)
        ?.getAttribute('data-state');
    return state('Components') === 'open' && state('Composables') === 'closed';
  });
  // A single-page section keeps search and the version in the header, in
  // either mode; the sidebar holds only what navigates between sections.
  for (const mode of ['single', 'single-groups']) {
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
      1,
      `${mode}: a single-page section keeps search in the header`
    );
    assert.equal(
      await page.locator('[data-duxt-sidebar] button:has(kbd)').count(),
      0,
      `${mode}: the sidebar does not take search from a single-page section`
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
  await page.waitForURL((url) => url.pathname === '/getting-started');
  await page.locator('[data-duxt-sidebar] button:has(kbd)').waitFor();
  // A long section name wraps inside the head instead of being cut.
  await page.goto(`${origin}/getting-started?fixture-sidebar=long`);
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
    'Sidebar head: search beside the tree, groups opening on arrival by link, back button, deep link and in-group navigation, the section picker, groups and folders that cannot fold, moving between folders, a single-page section in both modes and a long label passed.'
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
