#!/usr/bin/env node
import { checkComparison } from './comparison-fixture.ts';
import { checkWikiFixtures, WIKI_ROUTES } from './wiki-fixture.ts';
import {
  readFileSync,
  readdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { chromium, type Browser } from 'playwright-core';
import { browserPath, missingBrowser, hydrated } from './browser.ts';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { startBuiltServer } from './built-server.ts';
import { checkTerminals } from './terminal-fixture.ts';
import { checkConsoleFences } from './console-fixture.ts';
import { checkInstallChoice } from './install-choice-check.ts';
import { checkTabIcons } from './tab-icons-check.ts';
import { stageContentPack } from './staged-content-pack.ts';

const site = fileURLToPath(new URL('..', import.meta.url));
const origin = 'http://127.0.0.1:3125';
const bundleDirectory = mkdtempSync(join(tmpdir(), 'duxt-page-type-bundle-'));
const fixtureFile = join(site, 'fixtures/build-extension/page-types/index.md');
const fixtureSource = readFileSync(fixtureFile, 'utf8');
const wikiDir = join(site, 'fixtures/wiki-fixture/docs');
const wikiTarget = join(wikiDir, 'target.md');
const wikiTargetSource = readFileSync(wikiTarget, 'utf8');
const wikiModes = join(wikiDir, 'category/modes.md');
const wikiModesSource = readFileSync(wikiModes, 'utf8');
const wikiAdded = join(wikiDir, 'bundled.md');
let browser: Browser | undefined;
let staged: ReturnType<typeof stageContentPack> | undefined;
const server = startBuiltServer({
  port: 3125,
  origin,
  env: {
    NUXT_SITE_URL: origin,
    NUXT_PUBLIC_I18N_BASE_URL: origin,
    DUXT_CONTENT_BUNDLE_DIR: bundleDirectory,
    NUXT_IPX_FS_DIR: JSON.stringify([
      join(bundleDirectory, 'active/media'),
      join(site, '.output/public')
    ]),
    NUXT_DUXT_CONTENT_BUNDLES_POLL_SECONDS: '1'
  }
});
try {
  // Parse the changed fixture while assertions still read the original image.
  // The staged pack has no active pointer until those assertions finish.
  writeFileSync(
    fixtureFile,
    fixtureSource.replace('---\n', '---\ntype: fixture-category\n')
  );
  writeFileSync(
    wikiTarget,
    wikiTargetSource.replace(
      'categories: [Modes]',
      'categories: [Modes, Fresh group]'
    )
  );
  writeFileSync(
    wikiModes,
    wikiModesSource.replace(
      'categories: [Catalog]',
      'categories: [Catalog, Fresh group]'
    )
  );
  writeFileSync(
    wikiAdded,
    '---\ntitle: Bundled article\ncategories: [Modes, Fresh group]\n---\nNew content without an image rebuild.\n'
  );
  staged = stageContentPack(site, bundleDirectory);
  await server.ready();
  const executablePath = browserPath();
  if (!executablePath) throw new Error(missingBrowser('check:extensions'));
  browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
  // These checks use their own contexts. Start them while the HTTP
  // assertions read the original image, before activating the new bundle.
  const independent = Promise.all([
    checkTerminals(browser, origin),
    checkConsoleFences(browser, origin),
    checkTabIcons(browser, origin),
    checkInstallChoice(browser, origin)
  ]);
  // Always observe early rejection. The await below propagates the failure.
  void independent.catch(() => {});
  await checkWikiFixtures(origin);
  const response = await fetch(`${origin}/api/extension-fixture`);
  assert.equal(
    response.status,
    200,
    `${await response.clone().text()}\n${server.stderr()}`
  );
  const result = (await response.json()) as {
    page: { title: string; extensionFixture: string; layerFixture: string };
    inherited: { title: string; layerFixture: string };
    generated: { title: string; extensionFixture: string };
  };
  assert.equal(result.page.title, 'Layer source flavor');
  assert.equal(result.page.extensionFixture, 'flavor-from-layer');
  assert.equal(result.page.layerFixture, 'authored-layer-field');
  assert.equal(result.inherited.title, 'Inherited layer section');
  assert.equal(result.inherited.layerFixture, 'generated-layer-field');
  const inherited = await fetch(
    `${origin}/extension-fixture/inherited-layer-section`
  );
  assert.equal(inherited.status, 200);
  assert.match(await inherited.text(), /Inherited layer section/);
  const inheritedMarkdown = await fetch(
    `${origin}/extension-fixture/inherited-layer-section.md`
  );
  assert.equal(inheritedMarkdown.status, 200);
  assert.match(
    await inheritedMarkdown.text(),
    /Generated prose from the unoverridden layer parser/
  );
  assert.equal(result.generated.title, 'Site section override');
  assert.equal(result.generated.extensionFixture, 'generated-schema-field');
  const generated = await (
    await fetch(`${origin}/extension-fixture/fixture-section`)
  ).text();
  assert.match(generated, /Site section override/);
  const markdown = await (
    await fetch(`${origin}/extension-fixture/fixture-section.md`)
  ).text();
  assert.match(markdown, /Generated fixture prose from the site override/);
  // The edition switcher (#194): every option is a real link in the HTML,
  // to the counterpart page or, with the fallback hash, the closest page —
  // and always the target edition's default version.
  const switcher = async (path: string) => {
    const html = await (await fetch(`${origin}${path}`)).text();
    const { document } = new JSDOM(html).window;
    const nav = document.querySelector('nav[data-duxt-edition-switch]');
    assert.ok(nav, `${path} draws the edition switcher`);
    return Array.from(nav.querySelectorAll('a[href]'), (link) =>
      link.getAttribute('href')
    );
  };
  const from = (path: string) => `#edition-from=${encodeURIComponent(path)}`;
  assert.deepEqual(await switcher('/php/guide/models'), [
    '/php/guide/models',
    '/go/orm/models',
    `/rust/guide${from('/php/guide/models')}`
  ]);
  assert.deepEqual(await switcher('/php/only-php'), [
    '/php/only-php',
    `/go${from('/php/only-php')}`,
    `/rust${from('/php/only-php')}`
  ]);
  // #215: a French-only Go `v0` claims no English path, so the page Go v2
  // serves at `/go/v0/models` is offered as exact — no fallback hash.
  assert.deepEqual(await switcher('/php/v0/models'), [
    '/php/v0/models',
    '/go/v0/models',
    `/rust${from('/php/v0/models')}`
  ]);
  const goV0 = await fetch(`${origin}/go/v0/models`);
  assert.equal(goV0.status, 200, '/go/v0/models is served');
  assert.match(await goV0.text(), /Go v0 models/);
  assert.deepEqual(await switcher('/go/v1/install'), [
    '/php/install',
    '/go/v1/install',
    '/rust/install'
  ]);
  // Edition redirects (#203): an ordinary main-edition page answers its
  // unprefixed path with a 301, but a server route in a route group or with
  // an environment suffix keeps its URL — Nitro serves both there.
  const install = await fetch(`${origin}/install`, { redirect: 'manual' });
  assert.equal(install.status, 301, '/install redirects to the main edition');
  assert.equal(
    new URL(install.headers.get('location') ?? '', origin).pathname,
    '/php/install'
  );
  // A handler bundled only for development is absent here, so its path is
  // owed the redirect (#203, round 4).
  const preview = await fetch(`${origin}/preview`, { redirect: 'manual' });
  assert.equal(
    preview.status,
    301,
    '/preview redirects: its handler is dev-only'
  );
  assert.equal(
    new URL(preview.headers.get('location') ?? '', origin).pathname,
    '/php/preview'
  );
  // So is one `nitro.ignore` excludes (#203, round 5).
  const ignored = await fetch(`${origin}/ignored`, { redirect: 'manual' });
  assert.equal(
    ignored.status,
    301,
    '/ignored redirects: Nitro ignores its handler'
  );
  assert.equal(
    new URL(ignored.headers.get('location') ?? '', origin).pathname,
    '/php/ignored'
  );
  // So is a prerender-only handler nobody scheduled (#203, round 6).
  const unscheduled = await fetch(`${origin}/unscheduled`, {
    redirect: 'manual'
  });
  assert.equal(
    unscheduled.status,
    301,
    '/unscheduled redirects: its prerender handler was never scheduled'
  );
  assert.equal(
    new URL(unscheduled.headers.get('location') ?? '', origin).pathname,
    '/php/unscheduled'
  );
  // A prerender pattern reserves only the paths it wrote, and a wildcard
  // prerender rule writes nothing (#203, round 7).
  for (const [path, target] of [
    ['/catalog/two', '/php/catalog/two'],
    ['/wild/lost', '/php/wild/lost'],
    // Scheduled, but Nitro skips one for `prerender.ignore` and one for its
    // `prerender: false` rule (#203, round 8).
    ['/skipped', '/php/skipped'],
    ['/disabled', '/php/disabled'],
    // Seeded, then taken out of the run by a hook: nothing was written,
    // so nothing reserved it (round 10).
    ['/removed', '/php/removed']
  ] as const) {
    const response = await fetch(`${origin}${path}`, { redirect: 'manual' });
    assert.equal(response.status, 301, `${path} redirects: nothing wrote it`);
    assert.equal(
      new URL(response.headers.get('location') ?? '', origin).pathname,
      target
    );
  }
  // The redirect the layer took back off `/late` leaves the module's own
  // setting on that rule in place (#203, round 7).
  const late = await fetch(`${origin}/late`, { redirect: 'manual' });
  assert.equal(late.headers.get('x-module-rule'), 'edition-fixture');
  const owned = await fetch(`${origin}/php/owned-old`, { redirect: 'manual' });
  assert.equal(owned.headers.get('x-owned'), 'edition-fixture');
  const ready = await fetch(`${origin}/health/ready`, { redirect: 'manual' });
  assert.equal(ready.status, 200, 'readiness reaches the runtime');
  assert.equal(ready.headers.get('cache-control'), 'no-store');
  assert.equal(await ready.text(), 'OK');
  const unhealthy = await fetch(`${origin}/health/ready?verbose`, {
    headers: { accept: 'application/health+json', 'x-fixture-health': 'fail' }
  });
  assert.equal(unhealthy.status, 503);
  assert.equal(unhealthy.headers.get('cache-control'), 'no-store');
  assert.equal(
    unhealthy.headers.get('content-type'),
    'application/health+json'
  );
  assert.equal(unhealthy.headers.get('vary'), 'Accept');
  assert.deepEqual(await unhealthy.json(), {
    status: 'fail',
    checks: {
      content: [{ status: 'pass' }],
      'edition-fixture': [{ status: 'fail' }]
    }
  });
  const head = await fetch(`${origin}/health/ready`, {
    method: 'HEAD',
    headers: { accept: 'application/json', 'x-fixture-health': 'fail' }
  });
  assert.equal(head.status, 503);
  assert.equal(head.headers.get('content-type'), 'application/json');
  assert.equal(head.headers.get('cache-control'), 'no-store');
  assert.equal(await head.text(), '');
  // A route in a relative scan directory is served, so it keeps its URL, as
  // do a Nitro module's handler and a scheduled prerender handler's files.
  for (const [path, body] of [
    ['/late', 'edition-fixture-late'],
    ['/scheduled', 'edition-fixture-scheduled'],
    ['/catalog/one', 'edition-fixture-catalog-one'],
    // Only a `prerender:routes` hook scheduled it (#203, round 8), and the
    // prerenderer discovered the other mid-run (round 9).
    ['/hooked', 'edition-fixture-hooked'],
    ['/crawled', 'edition-fixture-crawled'],
    // Written as `slash/index.html`: both spellings are the file (round 10).
    ['/slash/', 'edition-fixture-slash'],
    ['/slash', 'edition-fixture-slash'],
    // A `redirectFrom` yields to the site's rule and route (round 9).
    ['/php/owned-old', 'edition-fixture-owned-old'],
    ['/health', 'edition-fixture-health'],
    ['/status', 'edition-fixture-status'],
    ['/metrics', 'edition-fixture-metrics']
  ] as const) {
    const response = await fetch(`${origin}${path}`, { redirect: 'manual' });
    assert.equal(
      response.status,
      200,
      `${path} reaches its server route, not a redirect`
    );
    // Plain text is the body; the one HTML fixture carries it as its text.
    const text = (await response.text()).trim();
    assert.ok(
      text === body || text.includes(`>${body}<`),
      `${path} answers ${body}, not: ${text.slice(0, 120)}`
    );
  }
  // Two releases whose names fold to one segment each keep a page, and the
  // timeline links to both (#184).
  const timeline = await (
    await fetch(`${origin}/extension-fixture/release-urls`)
  ).text();
  for (const [segment, title] of [
    ['v1.0.0-build-build.7', 'v1.0.0+build.7'],
    ['v1.0.0-build.7', 'v1.0.0-build.7']
  ] as const) {
    assert.ok(
      timeline.includes(`/extension-fixture/release-urls/${segment}"`),
      `The release timeline links to ${segment}`
    );
    const release = await fetch(
      `${origin}/extension-fixture/release-urls/${segment}`
    );
    assert.equal(release.status, 200, `${segment} is served`);
    const html = await release.text();
    // Compared as text: the title is data, not a pattern (CodeQL, #184).
    assert.ok(
      (/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? '').includes(title),
      `${segment} is the page of ${title}`
    );
  }
  const sharedReleases = '/extension-fixture/shared-releases';
  const readRelease = async (path: string) => {
    const response = await fetch(`${origin}${path}`);
    assert.equal(response.status, 200, `${path} is served`);
    return new JSDOM(await response.text()).window.document;
  };
  const shared = await readRelease(sharedReleases);
  for (const [segment, title, written, date] of [
    ['core-v1.3.0', 'core v1.3.0', 'February 03, 2026', '2026-02-03'],
    ['cli-v1.3.0', 'cli v1.3.0', '2026 Week 05', null]
  ] as const) {
    const path = `${sharedReleases}/${segment}`;
    const row = shared.querySelector(`main a[href="${path}"]`);
    assert.ok(row?.textContent?.includes(title));
    assert.ok(row?.textContent?.includes(written));
    assert.equal(
      row?.querySelector('time')?.getAttribute('datetime') ?? null,
      date
    );

    const release = await readRelease(path);
    assert.equal(release.querySelector('main h1')?.textContent?.trim(), title);
    const facts = release.querySelector('[data-duxt-release]');
    assert.ok(facts?.textContent?.includes(written));
    assert.equal(
      facts?.querySelector('time')?.getAttribute('datetime') ?? null,
      date
    );
  }
  const llms = await (await fetch(`${origin}/llms.txt`)).text();
  assert.match(llms, /extension-fixture\/fixture-section/);
  assert.match(llms, /extension-fixture\/inherited-layer-section/);
  const fixture = await fetch(`${origin}/?fixture-landing=operation`);
  assert.equal(fixture.status, 200);
  const home = await fixture.text();
  assert.match(home, /data-form-type="other"/);
  assert.match(home, /echoconsignment|\/echo/);
  for (const [path, expected] of [
    ['/page-types', 'article'],
    ['/page-types/category', 'category']
  ] as const) {
    const response = await fetch(`${origin}${path}`);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(
      html,
      new RegExp(
        `data-page-type-layout="${expected === 'article' ? 'fixture' : 'category'}"`
      )
    );
    assert.match(html, new RegExp(`data-page-type-template="${expected}"`));
    assert.match(
      html,
      new RegExp(
        `${expected === 'article' ? 'Article' : 'Category'} template supplied by the extension layer`
      )
    );
    assert.doesNotMatch(html, /<fixture-(article|category)-page/i);
    assert.match(html, /<link[^>]+rel="canonical"/);
  }
  const docsOverride = await (await fetch(`${origin}/page-types/docs`)).text();
  assert.doesNotMatch(docsOverride, /data-page-type-layout="fixture"/);
  assert.match(docsOverride, /Docs override fixture/);
  assert.match(docsOverride, /Ordinary content/);

  const page = await browser.newPage();
  const initialDumps: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/sql_dump.txt'))
      initialDumps.push(request.url());
  });
  for (const route of WIKI_ROUTES) {
    await page.goto(`${origin}${route}`);
    await hydrated(page);
    assert.equal(await page.locator('[data-wiki-layout]').count(), 1);
  }
  await page.goto(`${origin}/page-types`);
  await hydrated(page);
  await page.locator('[data-page-type-template="article"]').waitFor();
  assert.deepEqual(
    initialDumps,
    [],
    'SSR hydration reuses its selected layout without a browser database'
  );
  await page.getByRole('link', { name: 'Open category', exact: true }).click();
  await page.locator('[data-page-type-template="category"]').waitFor();
  await page.getByRole('link', { name: 'Open article', exact: true }).click();
  await page.locator('[data-page-type-template="article"]').waitFor();
  // The section link arrives in the docs layout through the Nuxt router.
  const documentStart = await page.evaluate(() => performance.timeOrigin);
  await page.getByRole('link', { name: 'Open docs', exact: true }).click();
  await page.waitForURL((url) =>
    /^\/getting-started\/[^/]+$/.test(url.pathname)
  );
  await page
    .locator('[data-page-type-layout="fixture"]')
    .waitFor({ state: 'detached' });
  assert.equal(
    await page.evaluate(() => performance.timeOrigin),
    documentStart
  );
  // The video embeds, answered here: the check never contacts a provider.
  const requested: string[] = [];
  await page.route(/youtube|vimeo/, (route) => {
    requested.push(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: 'video' });
  });
  await page.setViewportSize({ width: 412, height: 800 });
  await page.goto(`${origin}/page-types/videos`);
  await hydrated(page);
  for (const [provider, src] of [
    ['youtube', 'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?start=10'],
    ['vimeo', 'https://player.vimeo.com/video/1084537?dnt=1']
  ] as const) {
    const frame = page.locator(`[data-duxt-video="${provider}"]`);
    await frame.scrollIntoViewIfNeeded();
    assert.equal(await frame.getAttribute('src'), src);
    const box = await frame.boundingBox();
    assert.ok(
      box && box.x >= 0 && box.x + box.width <= 412,
      `${provider} fits a phone: ${JSON.stringify(box)}`
    );
    assert.ok(
      Math.abs(box.width / box.height - 16 / 9) < 0.05,
      `${provider} keeps 16:9: ${JSON.stringify(box)}`
    );
  }
  assert.ok(requested.length > 0, 'The frames load once they are in view');
  assert.ok(
    requested.every((url) => /youtube-nocookie\.com|player\.vimeo/.test(url)),
    `Only the embeds are requested: ${requested.join(', ')}`
  );
  const videoMarkdown = await (
    await fetch(`${origin}/page-types/videos.md`)
  ).text();
  assert.match(
    videoMarkdown,
    /\[Big Buck Bunny on YouTube\]\(https:\/\/www\.youtube\.com\/watch\?v=aqz-KE-bpKQ&t=10s\)/
  );
  assert.doesNotMatch(videoMarkdown, /::(?:youtube|vimeo)/);
  await Promise.all([independent, checkComparison(origin, page)]);
  await browser.close();
  browser = undefined;

  await staged.publish();
  let switchedHtml = '';
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const switched = await fetch(`${origin}/page-types?bundle=changed`);
    assert.equal(switched.status, 200, server.stderr());
    switchedHtml = await switched.text();
    if (switchedHtml.includes('data-page-type-template="category"')) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.match(switchedHtml, /data-page-type-template="category"/);
  assert.match(switchedHtml, /data-page-type-layout="category"/);
  assert.doesNotMatch(switchedHtml, /data-page-type-template="article"/);
  assert.match(switchedHtml, /Page type fixture/);
  const fresh = await fetch(
    `${origin}/wiki/category/fresh-group?bundle=changed`
  );
  assert.equal(
    fresh.status,
    200,
    'a category introduced by a bundle has a runtime route'
  );
  const freshHtml = await fresh.text();
  assert.match(freshHtml, /data-wiki-category/);
  assert.match(freshHtml, /Bundled article/);
  assert.match(freshHtml, /href="\/wiki\/target"/);
  assert.match(
    freshHtml,
    /href="\/wiki\/category\/modes"/,
    'category parent changes come from bundle columns'
  );
  const wiki = await fetch(`${origin}/wiki?bundle=changed`);
  assert.equal(wiki.status, 200);
  const wikiHtml = await wiki.text();
  assert.match(wikiHtml, /data-wiki-navbox/);
  assert.match(
    wikiHtml,
    /Bundled article/,
    'explicit/partial navboxes use current members'
  );
  assert.match(
    await (await fetch(`${origin}/de-DE/wiki/category/fresh-group`)).text(),
    /Bundled article/
  );
  assert.equal(
    (await fetch(`${origin}/wiki/category/not-a-category`)).status,
    404
  );

  const js = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory()
        ? js(join(dir, entry.name))
        : entry.name.endsWith('.js')
          ? [join(dir, entry.name)]
          : []
    );
  for (const file of js(join(site, '.output/public/_nuxt')))
    assert.doesNotMatch(
      readFileSync(file, 'utf8'),
      /DUXT_FIXTURE_PARSER_BUILD_ONLY/
    );
  console.log(
    'Build extensions: inherited layer parser/schema/flavor, separate site parser/schema overrides, release pages whose names fold alike, rendered operation demo, Markdown/llms exports, browser separation, extends-only page templates, client navigation and a real content-only bundle type switch passed.'
  );
} catch (error) {
  if (server.stderr().trim()) console.error(server.stderr().trim());
  throw error;
} finally {
  await staged?.stop();
  writeFileSync(fixtureFile, fixtureSource);
  writeFileSync(wikiTarget, wikiTargetSource);
  writeFileSync(wikiModes, wikiModesSource);
  rmSync(wikiAdded, { force: true });
  await browser?.close();
  await server.stop();
  rmSync(bundleDirectory, { recursive: true, force: true });
}
