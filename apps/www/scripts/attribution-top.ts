import assert from 'node:assert/strict';
import type { Browser } from 'playwright-core';
import { hydrated, type Page } from './browser.ts';

const PAGE = '/checkout/writing/components';
const TIMEOUT = 10_000;
const LANES = 6;

type Placement = 'footer' | '[data-duxt-sidebar-foot]';

const line = (page: Page, placement: Placement) =>
  page.locator(`${placement} a`).filter({ hasText: /duxt\s+v\d/ });

const under = (home: string, path: string) =>
  `${home === '/' ? '' : home}${path}`;

/** The home path of every language the built site is configured with. */
function homes(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector('#__nuxt') as Element & {
      __vue_app__: {
        config: {
          globalProperties: {
            $i18n: {
              defaultLocale: string;
              locales: { value: { code: string }[] };
            };
          };
        };
      };
    };
    const { defaultLocale, locales } =
      root.__vue_app__.config.globalProperties.$i18n;
    return locales.value.map(({ code }) =>
      code === defaultLocale ? '/' : `/${code}`
    );
  });
}

/** Open a page and leave it scrolled down, with a mark that a reload loses. */
async function open(page: Page, url: string) {
  const response = await page.goto(url);
  assert.equal(response?.status(), 200, url);
  await hydrated(page);
  await page.evaluate(() => {
    (window as { duxtSameTab?: boolean }).duxtSameTab = true;
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await page
    .waitForFunction(() => window.scrollY > 200, undefined, {
      timeout: TIMEOUT
    })
    .catch(() => assert.fail(`${url} does not scroll down`));
}

/** The start page at its clean `url`, at its top, in the tab of the click. */
async function assertTop(page: Page, url: string, where: string) {
  await page
    .waitForFunction(
      (url) =>
        location.href === url &&
        window.scrollY === 0 &&
        document.querySelector('[data-duxt-landing]') !== null,
      url,
      { timeout: TIMEOUT }
    )
    .catch(async (error: Error) => {
      if (error.name !== 'TimeoutError') throw error;
      const { href, top } = await page.evaluate(() => ({
        href: location.href,
        top: window.scrollY
      }));
      assert.fail(`${where}: ended at ${href}, ${top}px down`);
    });
  assert.ok(
    await page.evaluate(
      () => (window as { duxtSameTab?: boolean }).duxtSameTab
    ),
    `${where}: the page was loaded again`
  );
  assert.equal(page.context().pages().length, 1, `${where}: another tab`);
}

/** "Powered by duxt" on duxt's own site ends at the top of the start page (#609). */
export async function checkAttributionTop(browser: Browser, origin: string) {
  const run = async <T>(check: (page: Page) => Promise<T>) => {
    const context = await browser.newContext({
      locale: 'en-GB',
      viewport: { width: 1280, height: 800 }
    });
    try {
      return await check(await context.newPage());
    } finally {
      await context.close();
    }
  };

  const all = await run(async (page) => {
    await open(page, `${origin}/`);
    return homes(page);
  });
  assert.ok(all.includes('/') && all.includes('/de-DE'), all.join(', '));

  const checks = [
    ...[
      ...all.map((home) => [home, home] as const),
      ['/?x=1', '/'] as const,
      ['/#duxt-highlights', '/'] as const,
      ['/de-DE?x=1', '/de-DE'] as const
    ].map(([from, home]) => async (page: Page) => {
      await open(page, origin + from);
      const lang = () => page.evaluate(() => document.documentElement.lang);
      const before = await lang();
      await line(page, 'footer').click();
      await assertTop(page, origin + home, `${from}, footer`);
      assert.equal(await lang(), before, `${from}: the language stays`);
    }),
    async (page: Page) => {
      await open(page, `${origin}/`);
      await line(page, 'footer').press('Enter');
      await assertTop(page, `${origin}/`, '/, footer by keyboard');
    },
    async (page: Page) => {
      await open(page, `${origin}/`);
      const opened = page.context().waitForEvent('page', { timeout: TIMEOUT });
      await line(page, 'footer').click({ modifiers: ['ControlOrMeta'] });
      await opened;
      assert.ok(
        await page.evaluate(() => window.scrollY > 200),
        'A click that opens another tab leaves this page where it is'
      );
    },
    ...['/', '/de-DE'].flatMap((home) =>
      (
        [
          [1280, '[data-duxt-sidebar-foot]'],
          [800, 'footer']
        ] as const
      ).map(([width, placement]) => async (page: Page) => {
        const from = under(home, PAGE);
        await page.setViewportSize({ width, height: 800 });
        await open(page, origin + from);
        await line(page, placement).click();
        await assertTop(
          page,
          origin + home,
          `${from} at ${width}px, ${placement}`
        );
      })
    )
  ];
  // As many pages at once as the other checks beside this one leave room for.
  await Promise.all(
    Array.from({ length: LANES }, async () => {
      for (let check = checks.shift(); check; check = checks.shift())
        await run(check);
    })
  );
  console.log(
    `Attribution: "Powered by duxt" ends at the top of the start page, from the start page in ${all.length} locales and from a documentation page.`
  );
}
