import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import {
  browserPath,
  hydrated,
  launchBrowser,
  missingBrowser,
  type Page
} from '../../../apps/www/scripts/browser.ts';

/**
 * Does a prerendered page hydrate in the language of its HTML, and then change
 * to its reader's?
 *
 * The server never saw that reader, so their language can only follow the
 * hydration. `check:static-export` runs this on the sites it builds.
 */
const CHECK = 'check:static-export';
/** A string of the German interface, which only the file with its strings has. */
const GERMAN = 'Sprache wechseln';

/** What the site answers a request with, or nothing for a missing file. */
export type Host = (
  url: URL,
  headers: Record<string, string>
) => Promise<
  { path: string } | { body: Buffer; contentType: string } | undefined
>;
type Browser = Awaited<ReturnType<typeof launchBrowser>>;

/** A static host serving `dir`, without a fallback page. */
export const staticHost =
  (dir: string): Host =>
  async ({ pathname }) => {
    const path = [pathname, `${pathname}/index.html`]
      .map((file) => join(dir, file))
      .find((file) => statSync(file, { throwIfNoEntry: false })?.isFile());
    return path ? { path } : undefined;
  };

export async function withBrowser(run: (browser: Browser) => Promise<void>) {
  const executable = browserPath();
  assert.ok(executable, missingBrowser(CHECK));
  const browser = await launchBrowser(executable);
  try {
    await run(browser);
  } finally {
    await browser.close();
  }
}

/** The site as one reader opens it, with the hydration messages it logs. */
export async function openSite(
  browser: Browser,
  origin: string,
  host: Host,
  locale: string,
  cookie?: string
) {
  const page = await browser.newPage({ locale });
  if (cookie)
    await page
      .context()
      .addCookies([{ name: 'duxt_locale', value: cookie, url: origin }]);
  const mismatches: string[] = [];
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) mismatches.push(message.text());
  });
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    await route.fulfill(
      (await host(url, route.request().headers())) ?? { status: 404 }
    );
  });
  return { page, mismatches };
}

/** Hydrated, and past everything the page does by itself after that. */
export async function settled(page: Page) {
  await hydrated(page);
  await page.waitForLoadState('networkidle');
}

/** What a reader has in front of them, and the language kept for next time. */
async function seen(page: Page) {
  const { origin, href } = new URL(page.url());
  const cookies = await page.context().cookies(origin);
  return {
    title: (await page.locator('h1').innerText()).trim(),
    lang: await page.locator('html').getAttribute('lang'),
    at: href.slice(origin.length),
    stored: cookies.find(({ name }) => name === 'duxt_locale')?.value
  };
}

/**
 * Compare what the reader sees. The content of the other language is queried in
 * the browser, which takes no request and on a busy machine some time.
 */
export async function sees(
  page: Page,
  expected: Partial<Awaited<ReturnType<typeof seen>>>,
  message: string
) {
  const deadline = Date.now() + 20_000;
  for (;;) {
    const now = await seen(page);
    const actual = Object.fromEntries(
      Object.keys(expected).map((key) => [key, now[key as keyof typeof now]])
    );
    if (isDeepStrictEqual(actual, expected)) return;
    if (Date.now() > deadline) assert.deepEqual(actual, expected, message);
    await page.waitForTimeout(100);
  }
}

interface Reader {
  browser: string;
  cookie?: string;
  opens: string;
  title: string;
  /** The language and the address the reader ends up with. */
  lang: string;
  at?: string;
  /** The language kept for them, where that is not `lang`. */
  stored?: string;
}

/** Each reader gets their language, and no page is hydrated in another one. */
async function checkReaders(
  browser: Browser,
  origin: string,
  host: Host,
  readers: readonly Reader[]
) {
  for (const reader of readers) {
    const { opens, title, lang, at = opens, stored = lang } = reader;
    const { page, mismatches } = await openSite(
      browser,
      origin,
      host,
      reader.browser,
      reader.cookie
    );
    await page.goto(`${origin}${opens}`);
    await settled(page);
    const message = `${CHECK}: ${JSON.stringify(reader)}`;
    await sees(page, { title, lang, at, stored }, message);
    assert.deepEqual(mismatches, [], message);
    await page.close();
  }
}

/**
 * A page that focuses its title, scrolls, and has an async setup. With
 * `duxtHold` on the window it stays unhydrated until `duxtRelease()`, and with
 * `duxtChangeTo` its site replaces the language of the automatic change.
 */
export const readerPage = (title: string, more = '') => `<script setup>
const heading = useDuxtPageFocus();
if (import.meta.client && window.duxtChangeTo)
  useNuxtApp().hook('i18n:beforeLocaleSwitch', (change) => {
    change.newLocale = window.duxtChangeTo;
  });
const held = import.meta.client && useNuxtApp().isHydrating && window.duxtHold;
if (held) await new Promise((resolve) => (window.duxtRelease = resolve));
</script>
<template>
  <div>
    <h1 ref="heading">${title}</h1>
    ${more}
    <div style="height: 200vh" />
    <a id="x" href="#x">Anchor</a>
    <div style="height: 200vh" />
  </div>
</template>
`;

/** Run code of the app, as a control does that works at this moment. */
const inApp = (page: Page, code: string) =>
  page.evaluate(
    `(({ $router, $i18n }) => ${code})(document.querySelector('#__nuxt').__vue_app__.$nuxt)`
  );

/**
 * A German reader acts before the page has changed to their language: while it
 * hydrates, or once it is hydrated and the German strings are on their way.
 * `framed` is the latter with the page in the live window waiting for its
 * strings as well.
 */
async function actBefore(
  browser: Browser,
  origin: string,
  host: Host,
  moment: 'hydrated' | 'changed' | 'framed',
  opens: string,
  act: (page: Page) => Promise<unknown>,
  { fails = false } = {}
) {
  const asked = Promise.withResolvers<void>();
  const answered = Promise.withResolvers<void>();
  let missing = moment === 'framed' ? 2 : 1;
  const { page } = await openSite(
    browser,
    origin,
    async (url, headers) => {
      const answer = await host(url, headers);
      if (moment === 'hydrated' || !answer || !/\.js(on)?$/.test(url.pathname))
        return answer;
      const text = 'path' in answer ? readFileSync(answer.path) : answer.body;
      if (!text.includes(GERMAN)) return answer;
      if (--missing === 0) asked.resolve();
      await answered.promise;
      return fails ? undefined : answer;
    },
    'de-DE'
  );
  if (moment === 'hydrated') {
    await page.addInitScript('window.duxtHold = true');
    await page.goto(`${origin}${opens}`);
    await page.waitForFunction('!!window.duxtRelease');
  } else {
    await page.goto(`${origin}${opens}`);
    await hydrated(page);
    await asked.promise;
  }
  await act(page);
  answered.resolve();
  if (moment === 'hydrated') await page.evaluate('window.duxtRelease()');
  await settled(page);
  return page;
}

/** `/` follows the reader; an address that names its language keeps it. */
export async function checkPrefixedLanguage(origin: string, dir: string) {
  const host = staticHost(dir);
  const title = 'Live window';
  const german = { title, lang: 'de-DE', stored: 'de-DE' };
  const english = { title, lang: 'en-GB', stored: 'en-GB' };

  const inTurn = [
    (browser: Browser) =>
      checkReaders(browser, origin, host, [
        { browser: 'de-DE', opens: '/', at: '/de-DE/', ...german },
        {
          browser: 'en-GB',
          cookie: 'de-DE',
          opens: '/',
          at: '/de-DE/',
          ...german
        },
        { browser: 'de-DE', opens: '/?q=1#x', at: '/de-DE/?q=1#x', ...german },
        { browser: 'de-DE', cookie: 'en-GB', opens: '/', ...english },
        { browser: 'en-GB', opens: '/de-DE/', ...german }
      ]),

    // The change is no visit of its own.
    async (browser: Browser) => {
      const visits = async (locale: string) => {
        const { page } = await openSite(browser, origin, host, locale);
        await page.goto(`${origin}/?q=1#x`);
        await settled(page);
        const length = await page.evaluate(() => window.history.length);
        await page.close();
        return length;
      };
      assert.equal(
        await visits('de-DE'),
        await visits('en-GB'),
        `${CHECK}: history entries after opening /`
      );
    },

    // It leaves the reader where they are, on the page and in the tab order.
    async (browser: Browser) => {
      const place = (page: Page) =>
        page.evaluate(() => ({
          focused:
            document.activeElement?.id || document.activeElement?.tagName,
          top: Math.round(window.scrollY)
        }));
      for (const focused of ['x', 'BODY']) {
        const page = await actBefore(
          browser,
          origin,
          host,
          'hydrated',
          '/',
          async (page) => {
            await page.evaluate((id) => {
              document.getElementById(id)?.focus({ preventScroll: true });
              window.scrollTo(0, 500);
            }, focused);
            assert.deepEqual(await place(page), { focused, top: 500 });
            // Leaving now keeps the reader's language for the next time.
            await sees(
              page,
              { ...german, lang: 'en-GB', at: '/' },
              `${CHECK}: / while it hydrates`
            );
          }
        );
        await sees(page, { ...german, at: '/de-DE/' }, `${CHECK}: / after it`);
        assert.deepEqual(
          await place(page),
          { focused, top: 500 },
          `${CHECK}: scroll position and focus after the change`
        );
        await page.close();
      }
    },

    // A reader who is on their way, or chose a language, is left alone.
    async (browser: Browser) => {
      for (const moment of ['hydrated', 'changed'] as const)
        for (const [code, expected] of [
          [
            "$router.push('/guide/install/')",
            { title: 'Install', lang: 'en-GB', at: '/guide/install/' }
          ],
          [
            "$router.push('/en-US/live-window/')",
            { title, lang: 'en-US', at: '/en-US/live-window/' }
          ],
          ["$router.push('/')", { title, lang: 'en-GB', at: '/' }]
        ] as const) {
          const page = await actBefore(
            browser,
            origin,
            host,
            moment,
            '/',
            (page) => inApp(page, code)
          );
          await sees(
            page,
            expected,
            `${CHECK}: ${code} before the page has ${moment}`
          );
          await page.close();
        }
    },

    // Without its strings the language still leaves a page to read.
    async (browser: Browser) => {
      const page = await actBefore(
        browser,
        origin,
        host,
        'changed',
        '/',
        async () => {},
        { fails: true }
      );
      await sees(page, { title }, `${CHECK}: / without the German strings`);
      await page.close();
    }
  ];
  await withBrowser(async (browser) => {
    await Promise.all(inTurn.map((run) => run(browser)));
  });
}

/** One address serves every language, and the feed's links name theirs. */
export const SHARED_ADDRESS_READERS: readonly Reader[] = [
  {
    browser: 'de-DE',
    opens: '/news',
    title: 'Nachrichtenübersicht',
    lang: 'de-DE'
  },
  {
    browser: 'en-GB',
    cookie: 'de-DE',
    opens: '/news',
    title: 'Nachrichtenübersicht',
    lang: 'de-DE'
  },
  {
    browser: 'de-DE',
    cookie: 'en-GB',
    opens: '/news',
    title: 'News overview',
    lang: 'en-GB'
  },
  {
    browser: 'en-GB',
    opens: '/de-DE/news/first',
    title: 'Erster Eintrag',
    lang: 'de-DE',
    stored: 'en-GB'
  }
];

/** Readers of a Node server, which renders some pages and prerendered others. */
export const checkServerLanguage = (
  origin: string,
  host: Host,
  readers: readonly Reader[]
) => withBrowser((browser) => checkReaders(browser, origin, host, readers));

export async function checkSharedAddressLanguage(origin: string, dir: string) {
  const host = staticHost(dir);
  const follow = async (
    page: Page,
    path: string,
    title: string,
    lang: string
  ) => {
    await page
      .locator(`a:is([href="${path}"], [href="${path}/"]):visible`)
      .first()
      .click();
    await sees(page, { title, lang }, `${CHECK}: a link to ${path}`);
  };

  const inTurn = [
    (browser: Browser) =>
      checkReaders(browser, origin, host, SHARED_ADDRESS_READERS),

    // The language of a feed link ends with the page it opens.
    async (browser: Browser) => {
      const { page } = await openSite(browser, origin, host, 'en-GB');
      await page.goto(`${origin}/de-DE/news/first`);
      await settled(page);
      await follow(page, '/news', 'News overview', 'en-GB');
      await page.close();
    },

    // The automatic change is no choice, so a feed link still names its own.
    async (browser: Browser) => {
      const { page } = await openSite(browser, origin, host, 'de-DE');
      await page.goto(`${origin}/news`);
      await settled(page);
      await follow(page, '/news/first', 'First entry', 'en-GB');
      await follow(page, '/news', 'Nachrichtenübersicht', 'de-DE');
      await page.close();
    },

    async (browser: Browser) => {
      const german = { lang: 'de-DE', at: '/live-window', stored: 'de-DE' };
      for (const [moment, code, expected] of [
        ['hydrated', '0', german],
        [
          'hydrated',
          "$i18n.setLocale('en-GB')",
          { lang: 'en-GB', at: '/live-window', stored: 'en-GB' }
        ],
        [
          'changed',
          "$i18n.setLocale('en-GB')",
          { lang: 'en-GB', at: '/live-window', stored: 'en-GB' }
        ],
        // The next page is in the reader's language, or in the feed link's.
        ['hydrated', "$router.push('/news')", { ...german, at: '/news' }],
        ['changed', "$router.push('/news')", { ...german, at: '/news' }],
        [
          'changed',
          "$router.push('/news/first')",
          { lang: 'en-GB', at: '/news/first', stored: 'de-DE' }
        ]
      ] as const) {
        const page = await actBefore(
          browser,
          origin,
          host,
          moment,
          '/live-window',
          async (page) => {
            await sees(
              page,
              { lang: 'en-GB', stored: 'de-DE' },
              `${CHECK}: /live-window before it has ${moment}`
            );
            await inApp(page, code);
          }
        );
        await sees(
          page,
          expected,
          `${CHECK}: ${code} before the page has ${moment}`
        );
        if (expected.at === '/news/first')
          await follow(page, '/news', 'Nachrichtenübersicht', 'de-DE');
        await page.close();
      }
    },

    // The page in a live window changes by itself as well. It does not undo what
    // the reader chose on the page around it in the meantime.
    async (browser: Browser) => {
      const page = await actBefore(
        browser,
        origin,
        host,
        'framed',
        '/live-window',
        (page) => inApp(page, "$i18n.setLocale('en-GB')")
      );
      await page
        .frameLocator('iframe')
        .locator('html[lang="de-DE"]')
        .waitFor({ state: 'attached' });
      await sees(
        page,
        { lang: 'en-GB', at: '/live-window', stored: 'en-GB' },
        `${CHECK}: a language chosen while the live window starts`
      );
      await page.close();
    },

    // A site can replace the language of the change, which is stored then. The
    // live window stays empty: its page would store a language of its own.
    async (browser: Browser) => {
      const { page } = await openSite(
        browser,
        origin,
        async (url, headers) =>
          url.pathname.startsWith('/guide/') ? undefined : host(url, headers),
        'de-DE'
      );
      await page.addInitScript("window.duxtChangeTo = 'en-GB'");
      await page.goto(`${origin}/live-window`);
      await settled(page);
      await sees(
        page,
        { lang: 'en-GB', at: '/live-window', stored: 'en-GB' },
        `${CHECK}: the automatic change, replaced by the site`
      );
      await page.close();
    }
  ];
  await withBrowser(async (browser) => {
    await Promise.all(inTurn.map((run) => run(browser)));
  });
}
