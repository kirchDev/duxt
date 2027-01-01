/**
 * The interface languages the demo and the website do not serve, read in a
 * built site.
 *
 *   node scripts/check-locales.ts
 *
 * It builds `apps/fixtures/interface-locales`, which names fifteen languages
 * and extends every companion layer, and checks what a build alone cannot say:
 *
 *  - a page in Arabic or Hebrew runs right to left at phone and desktop width,
 *    while commands, paths and untranslated text keep their own direction;
 *  - languages and directions stay apart when pages and cards render at once,
 *    and a page rendered beside others is the one it is on its own;
 *  - an Arabic or Hebrew social card has letters rather than empty boxes;
 *  - the default search finds words in scripts that write without spaces;
 *  - neither Chinese script reaches a reader of the other one;
 *  - the names of controls and the error page speak the reader's language;
 *  - a heading with a number in it says the same on the server and in the
 *    browser, in the form the language counts with;
 *  - a language a module brings is served when the site lists it, and only then.
 *
 * It then builds `apps/fixtures/chinese-original` twice: a site written in one
 * Chinese script, whose reader of the other is told what they are looking at.
 * And `apps/fixtures/chinese-translated`, where other languages stand between
 * that reader and the original: in both directions, falling back to English and
 * to German. `locale-surfaces.ts` asks every surface of it for every kind of
 * page, and uses Copy Page as every reader. It does the latter once more where
 * all languages share one address, on a server and on a static export, and there
 * also after the reader changes language on a page opened from the feed.
 *
 * `DUXT_LOCALES_SITE` names a directory that already holds a built copy of the
 * first, for working on the check itself. `DUXT_LOCALES_SITE=none` skips the
 * first instead and runs the small ones. `CI_CHECK_PART` names the sites one CI
 * job takes; without it, one run takes them all.
 */
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, dirname, join, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  browserPath,
  hydrated,
  launchBrowser,
  missingBrowser,
  type Page
} from './browser.ts';
import {
  checkHandouts,
  checkSurfaces,
  withoutData,
  type SurfaceSite
} from './locale-surfaces.ts';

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

/**
 * A page only one Chinese script has, a word of it, and who must not get it. A
 * page both have proves nothing: the reader's own version hides the other.
 */
const MISSES: [locale: string, term: string, page: string][] = [
  ['zh-TW', '钥匙', 'simplified'],
  ['zh-CN', '鑰匙', 'traditional']
];

/** What a language says, from the files the layer ships. */
const messages = (folder: string, file: string) =>
  (
    JSON.parse(
      readFileSync(
        join(repo, `packages/duxt/i18n/locales/${folder}/duxt/${file}.json`),
        'utf8'
      )
    ) as { duxt: Record<string, Record<string, unknown>> }
  ).duxt[file]!;
const says = (folder: string) => {
  const ui = messages(folder, 'ui') as {
    close: string;
    sidebar: { toggle: string };
    commands: { title: string };
  };
  return {
    close: ui.close,
    languages: messages(folder, 'locale').switch as string,
    toggle: ui.sidebar.toggle,
    commands: ui.commands.title,
    breadcrumb: messages(folder, 'nav').breadcrumb as string,
    required: messages(folder, 'page').required as string,
    notFound: messages(folder, 'error').notFound as string,
    untranslated: (messages(folder, 'page').untranslated as { title: string })
      .title
  };
};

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

/** How long each site took, which is what the CI parts are balanced by. */
function report(site: string, done: string, start: number) {
  const seconds = (performance.now() - start) / 1000;
  console.log(`${basename(site)}: ${done} in ${seconds.toFixed(1)} s`);
}

async function build({ site, files }: { site: string; files?: boolean }) {
  const start = performance.now();
  const child = spawn(
    process.execPath,
    [
      join(site, 'node_modules/nuxt/bin/nuxt.mjs'),
      files ? 'generate' : 'build'
    ],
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
  report(site, 'built', start);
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

/**
 * The files of a static export, as a host without a server answers them.
 *
 * An address is looked up among the files the build wrote and never becomes a
 * path itself.
 */
async function serveFiles(site: string): Promise<Server> {
  const root = join(site, '.output/public');
  const written = new Map(
    readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const file = join(entry.parentPath, entry.name);
        return [`/${relative(root, file).replaceAll('\\', '/')}`, file];
      })
  );
  const files = createServer((request, response) => {
    const address = decodeURIComponent(request.url!.split('?')[0]!);
    const file =
      written.get(address) ?? written.get(posix.join(address, 'index.html'));
    const type = {
      html: 'text/html; charset=utf-8',
      js: 'text/javascript',
      css: 'text/css',
      json: 'application/json',
      wasm: 'application/wasm'
    }[file?.split('.').pop() ?? ''];
    response.writeHead(file ? 200 : 404, {
      'content-type': type ?? 'text/plain; charset=utf-8'
    });
    response.end(file && readFileSync(file));
  });
  await new Promise<void>((resolve, reject) => {
    files.once('error', reject);
    files.listen(port, '127.0.0.1', resolve);
  });
  return files;
}

/** Run `work` over `items`, a few at a time. */
async function each<T>(
  items: T[],
  work: (item: T) => Promise<void>,
  width = 5
) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: width }, async () => {
      for (let item = queue.shift(); item; item = queue.shift())
        await work(item);
    })
  );
}

const html = async (route: string, cookie = '') => {
  const response = await fetch(origin + route, { headers: { cookie } });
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
    'pl-PL',
    'eo',
    'ru-KZ',
    'uk-UA'
  ];
  const home = await html('/');
  const alternates = [
    ...home.body.matchAll(/<link[^>]*\bhreflang="([^"]+)"/g)
  ].map((match) => match[1]!);
  for (const locale of served)
    if (!alternates.includes(locale)) fail(`/ has no hreflang for ${locale}`);
  // `lt-LT` comes from a module, which hands it to i18n past the site's list.
  for (const locale of ['de-DE', 'fr-FR', 'it-IT', 'lt-LT']) {
    if (alternates.includes(locale)) fail(`/ offers ${locale}, not configured`);
    const { status } = await html(`/${locale}/docs`);
    if (status !== 404) fail(`/${locale}/docs answered ${status}, not 404`);
  }

  // Rendered at once, repeatedly: what is kept outside its request shows up in
  // another reader's page. One reader of each language has chosen a code sample,
  // which the server takes from a cookie.
  const sample = '/openapi/consignments/createconsignment';
  const wanted = served.flatMap((locale) =>
    [
      ['/docs/untranslated', ''],
      [sample, ''],
      [sample, 'duxt-request-sample=fetch']
    ].map(([route, cookie]) => ({
      route: `${locale === 'en-GB' ? '' : `/${locale}`}${route}`,
      cookie: cookie!,
      language: `${locale} ${RTL.includes(locale) ? 'rtl' : 'ltr'}`
    }))
  );
  const read = async ({ route, cookie }: (typeof wanted)[number]) =>
    (await html(route, cookie)).body;
  // The first page of a process to draw an icon has an empty entry for it in
  // its data, and no later one has.
  await Promise.all(wanted.map(read));
  const alone = new Map<string, string>();
  for (const page of wanted)
    alone.set(page.route + page.cookie, await read(page));
  for (const { route, cookie } of wanted)
    if (cookie && alone.get(route + cookie) === alone.get(route))
      fail(`${route} does not show the code sample its reader has chosen`);
  await Promise.all(
    [...wanted, ...wanted.toReversed()].map(async (page) => {
      const { route, cookie, language } = page;
      const body = await read(page);
      const actual = languageOf(body);
      if (actual !== language)
        fail(`${route} is "${actual}" beside other pages, not "${language}"`);
      const own = alone.get(route + cookie)!;
      if (body === own) return;
      let at = 0;
      while (body[at] === own[at]) at++;
      const part = (text: string) => JSON.stringify(text.slice(at, at + 80));
      fail(`${route} has ${part(body)} beside other pages, not ${part(own)}`);
    })
  );
}

/** The text of a page as delivered, without its data. */
const shown = (body: string) => withoutData(body).documentElement.outerHTML;

/** A module's own words win over duxt's, and duxt fills what it left out. */
async function checkModuleLocales(open: (width: number) => Promise<Page>) {
  for (const [locale, own, filled] of [
    ['eo', 'Sur ĉi tiu paĝo', says('en').breadcrumb],
    ['el-GR', 'Περιεχόμενα από το module', says('el').breadcrumb]
  ] as const) {
    const text = shown((await html(`/${locale}/docs/untranslated`)).body);
    if (!text.includes(own))
      fail(`/${locale} does not show the module's "${own}"`);
    if (!text.includes(filled))
      fail(`/${locale} does not fill in the layer's "${filled}"`);
  }

  const page = await open(1280);
  try {
    await page.goto(origin);
    await hydrated(page);
    await page
      .getByRole('button', { name: says('en').languages, exact: true })
      .first()
      .click();
    for (const name of ['Ελληνικά (module)', 'Esperanto'])
      await page
        .getByRole('menuitem')
        .filter({ hasText: name })
        .waitFor({ timeout: 10_000 });
  } catch (error) {
    fail(
      `The switcher does not name a module's languages: ${String(error).split('\n')[0]}`
    );
  } finally {
    await page.close();
  }
}

/** Text written in one Chinese script and English, or in one script alone. */
async function checkScripts() {
  const pages = new Map(
    await Promise.all(
      [
        '/zh-CN',
        '/zh-TW',
        '/pl-PL',
        '/vi-VN',
        '/zh-CN/docs/search',
        '/zh-TW/docs/search'
      ].map(async (route) => [route, shown((await html(route)).body)] as const)
    )
  );
  const expected: [route: string, has: string[], lacks: string[]][] = [
    [
      '/zh-TW',
      ['English for Traditional', '繁體介面', '僅有繁體說明'],
      ['简体界面', '仅有简体说明']
    ],
    [
      '/zh-CN',
      ['English for Simplified', '简体界面', '仅有简体说明'],
      ['繁體介面', '僅有繁體說明']
    ],
    // A block carries no notice, so it takes the English one.
    [
      '/zh-TW/docs/search',
      ['English block beside Traditional.', '繁體文字塊。'],
      ['简体文字块。']
    ],
    [
      '/zh-CN/docs/search',
      ['English block beside Simplified.', '简体文字块。'],
      ['繁體文字塊。']
    ],
    // The language between the two still falls back as configured.
    ['/pl-PL', ['简体界面'], []],
    ['/vi-VN', ['繁體介面'], []]
  ];
  for (const [route, has, lacks] of expected) {
    for (const text of has)
      if (!pages.get(route)!.includes(text))
        fail(`${route} does not show "${text}"`);
    for (const text of lacks)
      if (pages.get(route)!.includes(text)) fail(`${route} shows "${text}"`);
  }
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

/** What only the other Chinese script has is neither found nor served. */
async function checkMisses(open: (width: number) => Promise<Page>) {
  await each(MISSES, async ([locale, term, name]) => {
    const { status } = await html(`/${locale}/docs/${name}`);
    if (status !== 404)
      fail(`/${locale}/docs/${name} answered ${status}, not 404`);
    const page = await open(1280);
    try {
      await page.goto(`${origin}/${locale}/docs`);
      await hydrated(page);
      await page.keyboard.press('Control+k');
      const dialog = page.getByRole('dialog');
      await dialog.locator('input').first().fill(term);
      // The dialog names the term while it still searches, so the list has to
      // say it is done as well.
      await dialog
        .locator('[aria-busy="false"]', { hasText: term })
        .waitFor({ timeout: 15_000 });
      const hits = dialog.getByRole('option').filter({ hasText: term });
      if (await hits.count())
        fail(`The search in ${locale} finds "${term}" of the other script`);
    } catch (error) {
      fail(
        `The search in ${locale} does not answer "${term}": ${String(error).split('\n')[0]}`
      );
    } finally {
      await page.close();
    }
  });
}

/** The names of controls, as a screen reader gets them. */
async function checkControls(open: (width: number) => Promise<Page>) {
  const languages = [
    ['ar', 'ar'],
    ['ja-JP', 'ja'],
    ['zh-CN', 'zh-CN'],
    ['zh-TW', 'zh-TW']
  ] as const;
  await each([...languages], async ([locale, folder]) => {
    const words = says(folder);
    const where = `/${locale}/docs/controls`;
    const page = await open(1280);
    const exact = { exact: true } as const;
    const step = async (what: string, work: () => Promise<unknown>) => {
      try {
        await work();
      } catch (error) {
        fail(`${where}: ${what}: ${String(error).split('\n')[0]}`);
      }
    };
    const closes = async (count: number) => {
      const buttons = page
        .getByRole('dialog')
        .getByRole('button', { name: words.close, ...exact });
      await buttons.nth(count - 1).waitFor({ timeout: 10_000 });
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({ state: 'detached' });
    };
    try {
      await page.goto(origin + where);
      await hydrated(page);
      const owned = page.locator('[data-owned-controls]');
      await step(`"${words.required}" marks a field`, () =>
        page
          .locator('.typeset')
          .getByText(words.required, exact)
          .waitFor({ timeout: 10_000 })
      );
      await step('the breadcrumb has its name', () =>
        owned
          .getByRole('navigation', { name: words.breadcrumb, ...exact })
          .waitFor({ state: 'attached', timeout: 10_000 })
      );
      await step('the sidebar controls have their name', async () => {
        for (const slot of ['trigger', 'rail']) {
          const control = owned.locator(`[data-slot="sidebar-${slot}"]`);
          const name = await control.evaluate(
            (element) =>
              element.getAttribute('aria-label') ?? element.textContent?.trim()
          );
          assert.equal(name, words.toggle, slot);
        }
      });
      await step('the search closes by name', async () => {
        await page.keyboard.press('Control+k');
        await closes(1);
      });
      await step('the shortcut sheet closes by name', async () => {
        await page.keyboard.press('?');
        await closes(1);
      });
      await step('a dialog closes by name, twice', async () => {
        await owned.locator('[data-open="dialog"]').click();
        await closes(2);
      });
      await step('the command dialog has its name', async () => {
        await owned.locator('[data-open="command"]').click();
        await page
          .getByRole('dialog', { name: words.commands, ...exact })
          .waitFor({ timeout: 10_000 });
        await closes(1);
      });
    } finally {
      await page.close();
    }
  });
}

/** The error page translates its own words and nobody else's. */
async function checkErrors() {
  for (const [locale, folder] of [
    ['', 'en'],
    ['/ar', 'ar'],
    ['/ja-JP', 'ja'],
    ['/zh-TW', 'zh-TW']
  ] as const)
    for (const [path, heading] of [
      ['/docs/missing', says(folder).notFound],
      ['/docs/retired', 'Retired by the site']
    ] as const) {
      const response = await fetch(origin + locale + path, {
        headers: { accept: 'text/html' }
      });
      const title = withoutData(await response.text())
        .querySelector('h1')
        ?.textContent.trim();
      if (response.status !== 404)
        fail(`${locale}${path} answered ${response.status}, not 404`);
      if (title !== heading)
        fail(`${locale}${path} is titled "${title}", not "${heading}"`);
    }
}

/**
 * The gallery counts its three entries, before and after hydration.
 *
 * Three is a number Polish and Russian have a form of their own for. Both ends
 * pick it from their own `Intl`, so each is read by itself.
 */
async function checkCount(open: (width: number) => Promise<Page>) {
  await each(
    [
      ['', '3 entries'],
      ['/pl-PL', '3 wpisy'],
      ['/ru-RU', '3 записи'],
      // No gallery strings of its own: English words, counted in English.
      ['/eo', '3 entries'],
      // Its strings are the Russian ones, by `fallbackLocale`.
      ['/ru-KZ', '3 записи'],
      // The site wrote the plural alone, over a language duxt ships.
      ['/uk-UA', '3 у каталозі']
    ],
    async ([locale, heading]) => {
      const route = `${locale}/showcase`;
      const flat = (text?: string | null) => text?.replace(/\s+/g, ' ').trim();
      const sent = flat(
        withoutData((await html(route)).body).querySelector('h1')?.textContent
      );
      if (sent !== heading)
        fail(`${route} is delivered as "${sent}", not "${heading}"`);
      const page = await open(1280);
      try {
        await page.goto(origin + route);
        await hydrated(page);
        const read = flat(await page.locator('h1').first().textContent());
        if (read !== heading)
          fail(`${route} reads "${read}" in the browser, not "${heading}"`);
      } catch (error) {
        fail(`${route} could not be read: ${String(error).split('\n')[0]}`);
      } finally {
        await page.close();
      }
    }
  );
}

/**
 * The header under the notice, with long words and from the right.
 *
 * Its offset follows the notice a frame after a resize, so nothing is measured
 * before both stand still.
 */
async function checkHeader(open: (width: number) => Promise<Page>) {
  const jobs = ['ar', 'he-IL', 'el-GR', 'ru-RU', 'vi-VN'].flatMap((locale) =>
    [320, 390, 1280].map((width) => ({ locale, width }))
  );
  await each(jobs, async ({ locale, width }) => {
    const where = `The header of /${locale}/docs/untranslated at ${width} px`;
    const page = await open(width);
    try {
      await page.goto(`${origin}/${locale}/docs/untranslated`);
      await hydrated(page);
      await page.waitForFunction(
        () => {
          const header = document.querySelector('header');
          const notice = document
            .querySelector('[role="status"]:has(> [data-duxt-announcement])')
            ?.getBoundingClientRect();
          if (!header || !notice?.height) return false;
          const boxes = [header, ...header.querySelectorAll('a, button')].map(
            (element) => {
              const { x, y, width, height } = element.getBoundingClientRect();
              return [x, y, width, height];
            }
          );
          const seen = window as { duxtHeader?: string };
          const last = seen.duxtHeader;
          seen.duxtHeader = JSON.stringify(boxes);
          return (
            Math.abs(header.getBoundingClientRect().top - notice.bottom) <= 1 &&
            !header
              .getAnimations({ subtree: true })
              .some((animation) => animation instanceof CSSTransition) &&
            seen.duxtHeader === last
          );
        },
        undefined,
        { timeout: 10_000 }
      );
      const problems = await page.evaluate(() => {
        const controls = [
          ...document.querySelectorAll<HTMLElement>('header a, header button')
        ].filter(
          (element) =>
            element.checkVisibility({ visibilityProperty: true }) &&
            element.getBoundingClientRect().width > 1
        );
        const name = (element: HTMLElement) =>
          `"${(element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 40)}"`;
        const found: string[] = [];
        if (!controls.length) found.push('has no controls');
        for (const [index, control] of controls.entries()) {
          const box = control.getBoundingClientRect();
          if (box.left < -0.5 || box.right > innerWidth + 0.5)
            found.push(`cuts off ${name(control)}`);
          for (const other of controls.slice(index + 1)) {
            if (control.contains(other) || other.contains(control)) continue;
            const next = other.getBoundingClientRect();
            const across =
              Math.min(box.right, next.right) - Math.max(box.left, next.left);
            const down =
              Math.min(box.bottom, next.bottom) - Math.max(box.top, next.top);
            if (across > 1 && down > 1)
              found.push(`lays ${name(control)} over ${name(other)}`);
          }
        }
        return found;
      });
      for (const problem of problems) fail(`${where} ${problem}`);
    } catch (error) {
      fail(`${where} did not settle: ${String(error).split('\n')[0]}`);
    } finally {
      await page.close();
    }
  });
}

/** A site with one language, read in the other script. */
async function checkOriginal(original: string, reader: string) {
  const notice = says(reader).untranslated;
  // A folder and a group have no page whose notice would cover their names.
  const pages: [path: string, written: string[], heading: string][] = [
    [
      '/guide',
      [
        'The page as it was written.',
        'The block as it was written.',
        'Original page'
      ],
      'Urtext folder'
    ],
    [
      '/section/page',
      ['The page as it was written.', 'Original page'],
      'Urtext group'
    ]
  ];
  for (const [path, written, heading, foreign] of pages.flatMap((page) => [
    [...page, false] as const,
    [...page, true] as const
  ])) {
    const route = foreign ? `/${reader}${path}` : path;
    const { status, body } = await html(route);
    const text = shown(body);
    const where = `${route} of a site in ${original}`;
    if (status !== 200) fail(`${where} answered ${status}`);
    for (const words of written)
      if (!text.includes(words)) fail(`${where} does not show "${words}"`);
    if (text.includes(heading) === foreign)
      fail(`${where} ${foreign ? 'shows' : 'lacks'} "${heading}"`);
    if (text.includes('Folder Name') !== foreign)
      fail(`${where} ${foreign ? 'lacks' : 'shows'} "Folder Name"`);
    if (text.includes(notice) !== foreign)
      fail(`${where} ${foreign ? 'lacks' : 'carries'} the notice`);
    const hidden = /<meta[^>]*name="robots"[^>]*noindex/.test(body);
    if (hidden !== foreign)
      fail(`${where} is ${hidden ? '' : 'not '}kept out of search engines`);
  }

  // The site's own words exist in its language alone, its configured fallback.
  if (!shown((await html('/')).body).includes('Written once'))
    fail(`A site in ${original} does not show its own headline`);
  if (shown((await html(`/${reader}`)).body).includes('Written once'))
    fail(`/${reader} falls back to a message in ${original}`);
}

/**
 * A page that fell back to English, for a reader of the other script.
 *
 * English reads beside either script, so nothing on such a page says that a
 * block, a title or a group came out of the original.
 */
async function checkBetween(original: string, reader: string) {
  const notice = says(reader).untranslated;
  const pages: [
    route: string,
    has: string[],
    lacks: string[],
    foreign: boolean
  ][] = [
    [
      '/guide',
      [
        'The guide, Urtext.',
        'The block of the original',
        'Urtext topic',
        'Urtext folder',
        'Urtext retired'
      ],
      ['Folder Name', 'Retired Index'],
      false
    ],
    [
      `/${reader}/guide`,
      [
        'The guide in English.',
        'English guide',
        'English group',
        'English topic',
        'English entry',
        'English description.',
        'Reader both',
        // Folders without a name in a language the reader reads.
        'Folder Name',
        'Retired Index',
        // Pages only the original has go by their own title.
        'Only written once',
        'Second written once'
      ],
      ['The block of the original', 'Urtext', 'English both'],
      true
    ],
    [
      `/${reader}/both`,
      ['For the reader.', 'Reader description.'],
      ['Urtext'],
      false
    ],
    // The one exception, page and block alike.
    [
      `/${reader}/alone`,
      ['The page as it was written.', 'The block of the original'],
      ['Urtext guide', 'Urtext both', 'Urtext entry', 'Urtext topic'],
      true
    ],
    [
      `/${reader}/topic/alone`,
      ['The page as it was written.', 'Second written once', 'English entry'],
      ['Urtext entry', 'Urtext topic', 'Urtext alone group'],
      true
    ],
    [
      '/',
      ['The landing as it was written.', 'The block of the original'],
      [],
      false
    ],
    [
      `/${reader}`,
      ['The landing as it was written.', 'The block of the original'],
      [],
      true
    ]
  ];
  for (const [route, has, lacks, foreign] of pages) {
    const { status, body } = await html(route);
    const text = shown(body);
    const where = `${route} of a site translated from ${original}`;
    if (status !== 200) fail(`${where} answered ${status}`);
    for (const words of has)
      if (!text.includes(words)) fail(`${where} does not show "${words}"`);
    for (const words of lacks)
      if (text.includes(words)) fail(`${where} shows "${words}"`);
    if (text.includes(notice) !== foreign)
      fail(`${where} ${foreign ? 'lacks' : 'carries'} the notice`);
    const hidden = /<meta[^>]*name="robots"[^>]*noindex/.test(body);
    if (hidden !== foreign)
      fail(`${where} is ${hidden ? '' : 'not '}kept out of search engines`);
  }
}

const executable = browserPath();
if (!executable) {
  console.error(missingBrowser('The interface languages check'));
  process.exit(1);
}

interface ChineseSite {
  fixture: 'chinese-original' | 'chinese-translated';
  original: string;
  reader: string;
  fallback: SurfaceSite['fallback'];
  /** Every language at one address, chosen by the reader's browser. */
  unprefixed?: boolean;
  /** A static export instead of a server. */
  files?: boolean;
}

const directions = [
  ['zh-CN', 'zh-TW'],
  ['zh-TW', 'zh-CN']
] as const;
const chineseSites: ChineseSite[] = directions.flatMap(([original, reader]) => [
  { fixture: 'chinese-original', original, reader, fallback: 'en-GB' },
  { fixture: 'chinese-translated', original, reader, fallback: 'en-GB' },
  { fixture: 'chinese-translated', original, reader, fallback: 'de-DE' },
  ...[false, true].map((files) => ({
    fixture: 'chinese-translated' as const,
    original,
    reader,
    fallback: 'en-GB' as const,
    unprefixed: true,
    files
  }))
]);

/** A small Chinese site; the other direction exchanges the two codes. */
function prepareChinese(
  { fixture, original, fallback, unprefixed, files }: ChineseSite,
  site: string
) {
  const swap = (text: string) =>
    original === 'zh-TW'
      ? text.replace(/zh-(?:CN|TW)/g, (code) =>
          code === 'zh-CN' ? 'zh-TW' : 'zh-CN'
        )
      : text;
  const source = join(repo, 'apps/fixtures', fixture);
  for (const entry of readdirSync(source, {
    recursive: true,
    withFileTypes: true
  })) {
    if (!entry.isFile()) continue;
    const from = join(entry.parentPath, entry.name);
    const to = join(site, swap(relative(source, from)));
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, swap(readFileSync(from, 'utf8')));
  }
  if (fallback !== 'en-GB') {
    const config = join(site, 'i18n/i18n.config.ts');
    const text = readFileSync(config, 'utf8');
    writeFileSync(config, text.replaceAll('en-GB', fallback));
  }
  if (unprefixed) {
    const config = join(site, 'nuxt.config.ts');
    const text = readFileSync(config, 'utf8');
    const detection = 'detectBrowserLanguage: {';
    assert.ok(text.includes(detection), `${config} configures no detection`);
    writeFileSync(
      config,
      text.replace(
        detection,
        `strategy: 'no_prefix',\n    ${detection} redirectOn: 'all', cookieSecure: false,`
      )
    );
  }
  if (files) {
    const config = join(site, 'nuxt.config.ts');
    const text = readFileSync(config, 'utf8');
    // An export has the pages the build found, and no server for the others.
    const found = text.replace('crawlLinks: false', 'crawlLinks: true');
    assert.notEqual(found, text, `${config} does not switch the crawler off`);
    writeFileSync(config, found);
  }
  symlinkSync(join(repo, 'apps/www/node_modules'), join(site, 'node_modules'));
}

async function stop() {
  const child = server;
  const files = fileServer;
  server = fileServer = undefined;
  if (files) {
    files.closeAllConnections();
    await new Promise((resolve) => files.close(resolve));
  }
  if (!child) return;
  child.removeAllListeners('exit');
  const gone = new Promise((resolve) => child.once('exit', resolve));
  child.kill();
  await gone;
}

/** The sites of one CI job, so that each job builds two at once and no more. */
const partOf = ({ fixture, fallback, unprefixed, files }: ChineseSite) =>
  fixture === 'chinese-original'
    ? 'original'
    : unprefixed
      ? files
        ? 'export'
        : 'unprefixed'
      : fallback === 'en-GB'
        ? 'english'
        : 'german';
const part = process.env.CI_CHECK_PART;
const parts = ['large', ...new Set(chineseSites.map(partOf))];
if (part && !parts.includes(part))
  throw new Error(`Unknown locales part ${part}, not ${parts.join(', ')}`);

const small =
  process.env.DUXT_LOCALES_SITE === 'none' || (part && part !== 'large');
const existing = small ? undefined : process.env.DUXT_LOCALES_SITE;
const root = existing
  ? undefined
  : mkdtempSync(
      join(
        process.env.TMPDIR || process.env.RUNNER_TEMP || tmpdir(),
        'duxt-locales-'
      )
    );
let server: ChildProcess | undefined;
let fileServer: Server | undefined;
let surfaces = 0;
let handouts = 0;
try {
  const large = existing ?? join(root!, 'site');
  const chinese = existing
    ? []
    : chineseSites
        .filter((entry) => !part || part === partOf(entry))
        .map((entry) => ({
          ...entry,
          site: join(
            root!,
            [
              entry.fixture,
              entry.original,
              entry.fallback,
              entry.unprefixed && 'unprefixed',
              entry.files && 'files'
            ]
              .filter(Boolean)
              .join('-')
          )
        }));
  if (!small && !existing) prepare(large);
  for (const entry of chinese) prepareChinese(entry, entry.site);
  await each(
    [...(small || existing ? [] : [{ site: large }]), ...chinese],
    build,
    // A build keeps about two cores busy.
    Math.max(1, Math.floor(availableParallelism() / 2))
  );

  const browser = await launchBrowser(executable);
  try {
    const open = async (width: number, locale?: string) =>
      browser.newPage({
        viewport: { width, height: 900 },
        ...(locale && {
          locale,
          storageState: {
            cookies: [
              {
                name: 'duxt_locale',
                value: locale,
                domain: '127.0.0.1',
                path: '/',
                expires: -1,
                httpOnly: false,
                secure: false,
                sameSite: 'Lax' as const
              }
            ],
            origins: []
          }
        })
      });
    if (!small) {
      const start = performance.now();
      server = await serve(large);
      await checkRouting();
      await checkModuleLocales(open);
      await checkScripts();
      await checkErrors();
      await checkCards(large);
      await checkPages(open);
      await checkSearch(open);
      await checkMisses(open);
      await checkControls(open);
      await checkCount(open);
      await checkHeader(open);
      await stop();
      report(large, 'checked', start);
    }

    for (const entry of chinese) {
      const { fixture, original, reader, fallback, site } = entry;
      const start = performance.now();
      if (entry.files) fileServer = await serveFiles(site);
      else server = await serve(site);
      const surface = { origin, original, reader, fallback, open, fail };
      if (fixture === 'chinese-original') await checkOriginal(original, reader);
      else if (entry.unprefixed)
        handouts += await checkHandouts(surface, 'no_prefix', entry.files);
      else {
        if (fallback === 'en-GB') await checkBetween(original, reader);
        surfaces += await checkSurfaces(surface);
        handouts += await checkHandouts(surface, 'prefix_except_default');
      }
      await stop();
      report(site, 'checked', start);
    }
  } finally {
    await browser.close();
  }
} finally {
  await stop();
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
  small
    ? `Interface languages: the Chinese sites are in order, ${surfaces} answers of their surfaces and ${handouts} of the Markdown their pages and listings hand out included. The large one was skipped.`
    : `Interface languages: ${RTL.length * WIDTHS.length * ROUTES.length} right-to-left pages, ${SEARCHES.length + MISSES.length} searches, the names of controls, the social cards, ${surfaces} answers of the Chinese sites and ${handouts} of the Markdown they hand out are in order.`
);
