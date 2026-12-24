/**
 * The interface languages the demo and the website do not serve, read in a
 * built site.
 *
 *   node scripts/check-locales.ts
 *
 * It builds `apps/fixtures/interface-locales`, which names thirteen languages
 * and extends every companion layer, and checks what a build alone cannot say:
 *
 *  - a page in Arabic or Hebrew runs right to left at phone and desktop width,
 *    while commands, paths and untranslated text keep their own direction;
 *  - languages and directions stay apart when pages and cards render at once;
 *  - an Arabic or Hebrew social card has letters rather than empty boxes;
 *  - the default search finds words in scripts that write without spaces.
 *
 * `DUXT_LOCALES_SITE` names a directory that already holds a built copy, for
 * working on the check itself.
 */
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  browserPath,
  hydrated,
  launchBrowser,
  missingBrowser,
  type Page
} from './browser.ts';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const port = 3947;
const origin = `http://127.0.0.1:${port}`;
const RTL = ['ar', 'he-IL'];
const WIDTHS = [1280, 390];

/** One page per layer and per kind of page, without the locale in front. */
const ROUTES = [
  '',
  '/docs',
  '/docs/untranslated',
  '/docs/search',
  '/changelog',
  '/openapi',
  '/bruno',
  '/terraform',
  '/wiki',
  '/showcase'
];

/** A word from the middle of a sentence, and the page that has to come back. */
const SEARCHES: [locale: string, term: string][] = [
  ['ja-JP', '図書館'],
  ['ja-JP', '検索'],
  ['ko-KR', '색인'],
  ['zh-CN', '索引'],
  ['zh-CN', '软件'],
  ['zh-TW', '軟體'],
  ['th-TH', 'ห้องสมุด'],
  ['hi-IN', 'सूचकांक'],
  ['ar', 'فهرس'],
  ['he-IL', 'חיפוש']
];

const failures: string[] = [];
const fail = (message: string) => failures.push(message);

function prepare(site: string) {
  const demo = join(repo, 'apps/demo');
  cpSync(join(repo, 'apps/fixtures/interface-locales'), site, {
    recursive: true
  });
  mkdirSync(join(site, 'demo/none'), { recursive: true });
  writeFileSync(join(site, 'demo/none/.gitkeep'), '');
  for (const name of ['wiki', 'collection', 'v3.yaml', 'CHANGELOG.md'])
    cpSync(join(demo, 'content', name), join(site, 'demo', name), {
      recursive: true
    });
  cpSync(
    join(demo, 'fixtures/offline-terraform'),
    join(site, 'demo/terraform'),
    { recursive: true }
  );
  cpSync(join(demo, 'showcase'), join(site, 'showcase'), { recursive: true });
  symlinkSync(join(repo, 'apps/www/node_modules'), join(site, 'node_modules'));
}

async function build(site: string) {
  const child = spawn(
    process.execPath,
    [join(site, 'node_modules/nuxt/bin/nuxt.mjs'), 'build'],
    {
      cwd: site,
      env: {
        ...process.env,
        DUXT_LOCALES_FIXTURE_REPO: repo,
        // The prerenderer loads the renderer's binary from the site, whose
        // `node_modules` is the website's and does not hold it.
        NODE_PATH: join(repo, 'packages/duxt/node_modules'),
        NUXT_TELEMETRY_DISABLED: '1'
      },
      stdio: ['ignore', 'pipe', 'pipe']
    }
  );
  let log = '';
  child.stdout.on('data', (chunk) => (log += chunk));
  child.stderr.on('data', (chunk) => (log += chunk));
  const status = await new Promise<number | null>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  assert.equal(status, 0, `The fixture did not build:\n${log.slice(-6000)}`);
}

async function serve(site: string): Promise<ChildProcess> {
  const child = spawn(
    process.execPath,
    [join(site, '.output/server/index.mjs')],
    {
      cwd: site,
      env: {
        ...process.env,
        HOST: '127.0.0.1',
        PORT: String(port),
        NUXT_APP_SECRET: 'locales-check-'.repeat(4)
      },
      stdio: ['ignore', 'pipe', 'pipe']
    }
  );
  let log = '';
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`The server did not start:\n${log}`)),
      60_000
    );
    const read = (chunk: Buffer) => {
      log += chunk;
      if (!log.includes(`Listening on ${origin}`)) return;
      clearTimeout(timer);
      resolve();
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`The server exited with ${code}:\n${log}`));
    });
  });
  return child;
}

/** Run `work` over `items`, a few at a time. */
async function each<T>(items: T[], work: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      for (let item = queue.shift(); item; item = queue.shift())
        await work(item);
    })
  );
}

const html = async (route: string) => {
  const response = await fetch(origin + route);
  return { status: response.status, body: await response.text() };
};

const languageOf = (body: string) => {
  const tag = /<html[^>]*>/.exec(body)?.[0] ?? '';
  return [
    /\blang="([^"]*)"/.exec(tag)?.[1],
    /\bdir="([^"]*)"/.exec(tag)?.[1]
  ].join(' ');
};

/** Only the named languages are served, and none leaks into another's page. */
async function checkRouting() {
  const served = [
    'en-GB',
    'ar',
    'he-IL',
    'ja-JP',
    'ko-KR',
    'zh-CN',
    'zh-TW',
    'th-TH',
    'hi-IN',
    'el-GR',
    'ru-RU',
    'vi-VN',
    'pl-PL'
  ];
  const home = await html('/');
  const alternates = [
    ...home.body.matchAll(/<link[^>]*\bhreflang="([^"]+)"/g)
  ].map((match) => match[1]!);
  for (const locale of served)
    if (!alternates.includes(locale)) fail(`/ has no hreflang for ${locale}`);
  for (const locale of ['de-DE', 'fr-FR', 'it-IT']) {
    if (alternates.includes(locale)) fail(`/ offers ${locale}, not configured`);
    const { status } = await html(`/${locale}/docs`);
    if (status !== 404) fail(`/${locale}/docs answered ${status}, not 404`);
  }

  // Rendered at once, repeatedly: a language kept outside its request shows
  // up as another page's.
  const wanted = Array.from({ length: 4 }, () => served).flat();
  await Promise.all(
    wanted.map(async (locale) => {
      const route = `${locale === 'en-GB' ? '' : `/${locale}`}/docs/untranslated`;
      const expected = `${locale} ${RTL.includes(locale) ? 'rtl' : 'ltr'}`;
      const actual = languageOf((await html(route)).body);
      if (actual !== expected)
        fail(`${route} is "${actual}" beside other pages, not "${expected}"`);
    })
  );
}

const card = async (route: string) => {
  const { body } = await html(route);
  const url = /property="og:image" content="([^"]+)"/
    .exec(body)?.[1]
    ?.replaceAll('&amp;', '&');
  assert.ok(url, `${route} names no social card`);
  const response = await fetch(origin + url.replace(/^https?:\/\/[^/]+/, ''));
  assert.equal(response.status, 200, `The card of ${route} did not render`);
  return Buffer.from(await response.arrayBuffer()).toString('base64');
};

async function checkCards(site: string) {
  // Two titles of the same length: a font without their letters draws the same
  // empty boxes for both. The Arabic pair is prerendered, the others are drawn
  // on request.
  for (const n of ['one', 'two'])
    assert.ok(
      existsSync(join(site, `.output/public/ar/docs/card-${n}/index.html`)),
      `The fixture did not prerender the Arabic card-${n}`
    );
  const pair = (locale: string) =>
    Promise.all(['one', 'two'].map((n) => card(`/${locale}/docs/card-${n}`)));
  const [arabic, hebrew, japanese] = await Promise.all(
    ['ar', 'he-IL', 'ja-JP'].map(pair)
  );
  if (arabic![0] === arabic![1]) fail('An Arabic card draws empty boxes');
  if (hebrew![0] === hebrew![1]) fail('A Hebrew card draws empty boxes');
  // duxt ships no Japanese font, which is what proves the comparison above can
  // tell. Once it does, another script has to stand here.
  if (japanese![0] !== japanese![1])
    fail('The Japanese cards differ, so the empty-box comparison is unproven');

  const route = '/docs/untranslated';
  const cards = await Promise.all(
    ['', '/ar', '', '/ar', '', '/ar'].map((locale) => card(locale + route))
  );
  if (cards[0] === cards[1])
    fail('One card serves an English and an Arabic page of the same title');
  if (new Set(cards).size !== 2)
    fail('Cards rendered at the same time take on each other’s direction');
}

/** What an open page shows in the wrong order, or outside its width. */
function misplaced(page: Page) {
  return page.evaluate(() => {
    const found: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth + 1)
      found.push(
        `scrolls sideways, ${root.scrollWidth} in ${root.clientWidth} px`
      );

    // A run of Latin text whose characters step backwards on one line was
    // reordered by the page's direction: `docs/` as `/docs`.
    const rightToLeft = /[\u0590-\u08ff\ufb1d-\ufefc\u200f]/;
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT
    );
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue ?? '';
      const element = node.parentElement!;
      if (
        !/[A-Za-z0-9]/.test(text) ||
        rightToLeft.test(text) ||
        !element.checkVisibility() ||
        element.closest('svg, script, style, noscript, textarea')
      )
        continue;
      let last: DOMRect | undefined;
      for (let index = 0; index < text.length; index++) {
        if (/\s/.test(text[index]!)) continue;
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        const box = range.getClientRects()[0];
        if (!box?.width) continue;
        if (
          last &&
          Math.abs(last.top - box.top) < 3 &&
          box.left < last.left - 0.5
        ) {
          found.push(
            `reorders "${text.trim().slice(0, 80)}" in <${element.localName}>`
          );
          break;
        }
        last = box;
      }
    }
    return [...new Set(found)];
  });
}

async function checkPages(open: (width: number) => Promise<Page>) {
  const jobs = RTL.flatMap((locale) =>
    WIDTHS.flatMap((width) => ROUTES.map((path) => ({ locale, width, path })))
  );
  await each(jobs, async ({ locale, width, path }) => {
    const route = `/${locale}${path}`;
    const page = await open(width);
    const where = `${route} at ${width} px`;
    page.on('pageerror', (error) => fail(`${where} threw ${error.message}`));
    try {
      const response = await page.goto(origin + route);
      if (response?.status() !== 200)
        return void fail(`${where} answered ${response?.status()}`);
      await hydrated(page);
      const direction = await page.evaluate(
        () => getComputedStyle(document.body).direction
      );
      if (direction !== 'rtl') fail(`${where} runs ${direction}`);
      for (const problem of await misplaced(page)) fail(`${where} ${problem}`);

      if (path === '/docs/untranslated') await checkUntranslated(page, where);
    } catch (error) {
      fail(`${where} could not be read: ${String(error).split('\n')[0]}`);
    } finally {
      await page.close();
    }
  });
}

/** Untranslated English inside an Arabic or Hebrew page reads left to right. */
async function checkUntranslated(page: Page, where: string) {
  const directions = await page.evaluate(() =>
    ['h1', '.typeset p', '.typeset pre', '.typeset table'].map((selector) => {
      const element = document.querySelector(selector);
      const inner = element?.querySelector('bdi') ?? element;
      return [selector, inner && getComputedStyle(inner).direction] as const;
    })
  );
  for (const [selector, direction] of directions)
    if (direction !== 'ltr')
      fail(`${where} renders English ${selector} ${direction ?? 'nowhere'}`);
}

async function checkSearch(open: (width: number) => Promise<Page>) {
  await each(SEARCHES, async ([locale, term]) => {
    const page = await open(1280);
    try {
      await page.goto(`${origin}/${locale}/docs`);
      await hydrated(page);
      await page.keyboard.press('Control+k');
      const input = page.getByRole('dialog').locator('input').first();
      await input.fill(term);
      const hit = page
        .getByRole('dialog')
        .getByRole('option')
        .filter({ hasText: term })
        .first();
      await hit.waitFor({ timeout: 15_000 });
      if (RTL.includes(locale))
        for (const problem of await misplaced(page))
          fail(`The search in ${locale} ${problem}`);
      await hit.click();
      await page.waitForURL(`**/${locale}/docs/search*`, { timeout: 10_000 });
    } catch (error) {
      fail(
        `The search in ${locale} does not lead from "${term}" to its page: ${String(error).split('\n')[0]}`
      );
    } finally {
      await page.close();
    }
  });
}

const executable = browserPath();
if (!executable) {
  console.error(missingBrowser('The interface languages check'));
  process.exit(1);
}

const existing = process.env.DUXT_LOCALES_SITE;
const root = existing
  ? undefined
  : mkdtempSync(
      join(
        process.env.TMPDIR || process.env.RUNNER_TEMP || tmpdir(),
        'duxt-locales-'
      )
    );
let server: ChildProcess | undefined;
try {
  const site = existing ?? join(root!, 'site');
  if (!existing) {
    prepare(site);
    await build(site);
  }
  server = await serve(site);
  const browser = await launchBrowser(executable);
  try {
    const open = async (width: number) =>
      browser.newPage({ viewport: { width, height: 900 } });
    await checkRouting();
    await checkCards(site);
    await checkPages(open);
    await checkSearch(open);
  } finally {
    await browser.close();
  }
} finally {
  server?.removeAllListeners('exit');
  server?.kill();
  if (root) rmSync(root, { force: true, recursive: true });
}

if (failures.length) {
  console.error(
    `\n${failures.length} problem(s) with the interface languages:\n`
  );
  for (const failure of failures.sort()) console.error(`  ${failure}`);
  process.exit(1);
}
console.log(
  `Interface languages: ${RTL.length * WIDTHS.length * ROUTES.length} right-to-left pages, ${SEARCHES.length} searches and the social cards are in order.`
);
