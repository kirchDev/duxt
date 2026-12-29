import assert from 'node:assert/strict';
import type { Browser, Request } from 'playwright-core';
import { hydrated, type Page } from './browser.ts';

const WIDE = 1440;
const PHONE = 412;
/** A long page whose layout is complete before it is scrolled. */
const LONG = '/docs/synced-tabs';
/** A heading near its end. */
const LATE = 'a-wrapper-that-drops-its-tab';
/** A Wiki article without a picture, which would move the headings when it loads. */
const ARTICLE = '/wiki/field-notes';
const TRY_IT = '/openapi/demo/echoconsignment';

type Router = {
  push(
    to: string | { query: Record<string, string>; hash?: string }
  ): Promise<unknown>;
  getRoutes(): { meta: Record<string, unknown> }[];
  currentRoute: { value: { path: string } };
};
type NuxtRoot = Element & {
  __vue_app__: { config: { globalProperties: { $router: Router } } };
};

/** What has focus, and where the page is. */
function read(page: Page) {
  return page.evaluate(() => {
    const active = document.activeElement;
    return {
      active:
        !active || active === document.body
          ? 'no element'
          : `${active.localName}${active.id && `#${active.id}`} "${(
              active.getAttribute('aria-label') ??
              active.textContent ??
              ''
            )
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 60)}"`,
      top: Math.round(window.scrollY)
    };
  });
}

/** The requests of a page that are still open. */
const loading = new WeakMap<Page, Set<Request>>();

function watchLoading(page: Page) {
  const open = new Set<Request>();
  loading.set(page, open);
  page.on('request', (request) => open.add(request));
  page.on('requestfinished', (request) => open.delete(request));
  page.on('requestfailed', (request) => open.delete(request));
}

/**
 * Waits until nothing that moves focus is left to run: no overlay is open or
 * closing, nothing is loading, and focus and scroll position held still for a
 * while.
 */
async function settled(page: Page) {
  const deadline = Date.now() + 15_000;
  await page.waitForFunction(
    () => !document.querySelector('[role="dialog"], [role="menu"]')
  );
  let last = '';
  for (let still = 0; still < 6;) {
    await page.waitForTimeout(50);
    const now = JSON.stringify(await read(page));
    still = now === last && !loading.get(page)?.size ? still + 1 : 0;
    last = now;
    assert.ok(Date.now() < deadline, 'the page comes to rest');
  }
}

/**
 * Pictures, icons, styles and fonts arrive after the page has taken focus, on
 * every run instead of only on a slow one.
 */
async function loadLate(page: Page) {
  await page.route('**/*', async (route) => {
    const type = route.request().resourceType();
    const late =
      ['image', 'stylesheet', 'font'].includes(type) ||
      route.request().url().includes('/_nuxt_icon/');
    if (late) await new Promise((resolve) => setTimeout(resolve, 500));
    // The page may have closed or dropped the request meanwhile.
    await route.continue().catch(() => undefined);
  });
}

async function open(page: Page, url: string) {
  const response = await page.goto(url);
  assert.equal(response?.status(), 200, url);
  await hydrated(page);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await settled(page);
}

async function scrollTo(page: Page, top: number) {
  await page.evaluate((y) => window.scrollTo(0, y), top);
  await settled(page);
  const { top: reached } = await read(page);
  assert.equal(reached, top, 'the page is long enough to scroll');
}

const push = (page: Page, ...paths: string[]) =>
  page.evaluate((targets) => {
    const { $router } = (document.querySelector('#__nuxt') as NuxtRoot)
      .__vue_app__.config.globalProperties;
    for (const target of targets) void $router.push(target);
  }, paths);

/** The title of the page at `path` has focus, and Tab stays in the article. */
async function assertTitle(page: Page, path: string) {
  await page.waitForURL((url) => url.pathname === path);
  await settled(page);
  const title = await page.locator('main h1').textContent();
  assert.ok(
    await page.evaluate(
      () => document.activeElement === document.querySelector('main h1')
    ),
    `the title "${title?.trim()}" has focus, not ${(await read(page)).active}`
  );
}

async function assertTabInArticle(page: Page) {
  const { top } = await read(page);
  await page.keyboard.press('Tab');
  const now = await read(page);
  assert.ok(
    await page.evaluate(() =>
      document.querySelector('main')!.contains(document.activeElement)
    ),
    `Tab stays in the article, not on ${now.active}`
  );
  return { top, now };
}

/** The page at `path` is at its top: its title has focus, and Tab stays there. */
async function assertTop(page: Page, path: string) {
  await assertTitle(page, path);
  const tab = await assertTabInArticle(page);
  assert.deepEqual([tab.top, tab.now.top], [0, 0], 'Tab stays at the top');
}

/** Tab continues from the heading `id`, which stays where the jump put it. */
async function assertContinues(page: Page, id: string) {
  await page.waitForURL((url) => decodeURIComponent(url.hash) === `#${id}`);
  await settled(page);
  const before = await read(page);
  assert.ok(before.top > 0, 'the jump scrolled the page');
  assert.ok(
    await page.evaluate((target) => {
      const { top } = document.getElementById(target)!.getBoundingClientRect();
      return top >= 0 && top < innerHeight;
    }, id),
    'the heading is in view'
  );
  await page.keyboard.press('Tab');
  const after = await read(page);
  assert.ok(
    await page.evaluate((target) => {
      const heading = document.getElementById(target)!;
      const active = document.activeElement!;
      return (
        document.querySelector('main')!.contains(active) &&
        Boolean(
          heading.compareDocumentPosition(active) &
          Node.DOCUMENT_POSITION_FOLLOWING
        )
      );
    }, id),
    `Tab continues from #${id}, not from ${before.active} to ${after.active}`
  );
  assert.equal(after.top, before.top, 'Tab leaves the position alone');
}

/** The first heading in view has focus, at the position Back restored. */
async function assertRestored(page: Page, path: string, top: number) {
  await page.waitForURL((url) => url.pathname === path);
  await settled(page);
  const now = await read(page);
  assert.equal(now.top, top, 'the position is restored');
  const expected = await page.evaluate(() => {
    const bar = Math.max(
      ...[
        ...document.querySelectorAll('header, main [data-duxt-context-bar]')
      ].map((element) => element.getBoundingClientRect().bottom)
    );
    return [...document.querySelectorAll('main :is(h1, h2, h3, h4)')].find(
      (heading) => heading.getBoundingClientRect().top >= bar
    )?.id;
  });
  assert.ok(expected, 'a heading is in view');
  assert.equal(
    await page.evaluate(() => document.activeElement!.id),
    expected,
    `#${expected} has focus, not ${now.active}`
  );
  const tab = await assertTabInArticle(page);
  assert.equal(tab.now.top, top, 'Tab continues at the restored place');
}

/** With no heading in view, an element in view has focus at that position. */
async function assertElementInView(page: Page, path: string, top: number) {
  await page.waitForURL((url) => url.pathname === path);
  await settled(page);
  const now = await read(page);
  assert.equal(now.top, top, 'the position is restored');
  assert.ok(
    await page.evaluate(() => {
      const active = document.activeElement!;
      const { top } = active.getBoundingClientRect();
      return (
        !active.matches('h1, h2, h3, h4') &&
        document.querySelector('main')!.contains(active) &&
        top > 0 &&
        top < innerHeight
      );
    }),
    `an element in view has focus, not ${now.active}`
  );
  const tab = await assertTabInArticle(page);
  assert.equal(tab.now.top, top, 'Tab continues at the restored place');
}

const contents = (page: Page) =>
  page.locator('main').getByRole('navigation', { name: 'On this page' });

async function openOutline(page: Page) {
  await page.locator('[data-duxt-outline-trigger]').click();
  const outline = page.getByRole('dialog', { name: 'On this page' });
  await outline.waitFor();
  return outline;
}

async function search(page: Page, term: string, hit: RegExp) {
  await page.locator('button:has(kbd):visible').first().click();
  await page.getByRole('dialog').locator('input').fill(term);
  await page.getByRole('option').filter({ hasText: hit }).click();
}

/** Follows the last entry of a list of headings and names its target. */
async function jump(
  page: Page,
  list: ReturnType<Page['locator']>,
  by: 'pointer' | 'Enter'
) {
  const link = list.locator('a[href^="#"]').last();
  const id = decodeURIComponent((await link.getAttribute('href'))!.slice(1));
  if (by === 'pointer') await link.click();
  else await link.press('Enter');
  return id;
}

interface Case {
  name: string;
  width: number;
  run(page: Page, origin: string): Promise<void>;
}

const jumps: Case[] = (['pointer', 'Enter'] as const).flatMap((by) => [
  {
    name: `a jump from the contents column (${by})`,
    width: WIDE,
    async run(page, origin) {
      await open(page, `${origin}/docs/images`);
      await assertContinues(page, await jump(page, contents(page), by));
    }
  },
  {
    name: `a jump from the outline sidebar (${by})`,
    width: PHONE,
    async run(page, origin) {
      await open(page, `${origin}/docs/images`);
      await assertContinues(
        page,
        await jump(page, await openOutline(page), by)
      );
    }
  }
]);

const CASES: Case[] = [
  ...jumps,
  {
    name: 'a search result on the same page, twice',
    width: WIDE,
    async run(page, origin) {
      await open(page, origin + LONG);
      for (let time = 0; time < 2; time++) {
        await search(page, 'wrapper', /^\s*A wrapper that/);
        await assertContinues(page, LATE);
        await scrollTo(page, 0);
      }
    }
  },
  {
    name: 'the outline sidebar closed without a jump',
    width: PHONE,
    async run(page, origin) {
      await open(page, `${origin}/docs/images`);
      for (const close of ['Escape', 'button']) {
        const outline = await openOutline(page);
        if (close === 'Escape') await page.keyboard.press('Escape');
        else await outline.getByRole('button', { name: 'Close' }).click();
        await settled(page);
        assert.ok(
          await page
            .locator('[data-duxt-outline-trigger]')
            .evaluate((button) => document.activeElement === button),
          `${close}: focus is back on the button, not on ${(await read(page)).active}`
        );
      }
    }
  },
  {
    name: 'a jump to a heading that does not exist',
    width: WIDE,
    async run(page, origin) {
      await open(page, `${origin}/docs/images`);
      const link = contents(page).locator('a').first();
      await link.focus();
      const before = await read(page);
      await push(page, '/docs/images#nowhere');
      await page.waitForURL('**#nowhere');
      await settled(page);
      assert.deepEqual(await read(page), before);
    }
  },
  {
    name: 'a try-it link on a narrow screen',
    width: PHONE,
    async run(page, origin) {
      await open(page, origin + TRY_IT);
      const id = await page
        .locator('[id$="-try-it"]')
        .first()
        .getAttribute('id');
      await push(page, `${TRY_IT}#${id}`);
      const drawer = page.locator('[data-duxt-try-it-drawer]');
      await drawer.waitFor();
      await page.waitForTimeout(700);
      assert.ok(
        await drawer.evaluate((element) =>
          element.contains(document.activeElement)
        ),
        `focus stays in the drawer, not on ${(await read(page)).active}`
      );
    }
  },
  {
    name: 'a page from the sidebar',
    width: WIDE,
    async run(page, origin) {
      await open(page, `${origin}/docs/versions`);
      await page
        .locator('[data-duxt-sidebar]')
        .getByRole('link', { name: 'Comparison table' })
        .press('Enter');
      await assertTitle(page, '/docs/comparison');
      await assertTabInArticle(page);
    }
  },
  {
    name: 'the page shortcuts from the focused title',
    width: WIDE,
    async run(page, origin) {
      await open(page, `${origin}/docs/versions`);
      await push(page, LONG);
      await assertTitle(page, LONG);
      const next = await page
        .getByRole('navigation', { name: 'Page navigation' })
        .getByRole('link')
        .last()
        .getAttribute('href');
      await page.keyboard.press(']');
      await assertTitle(page, next!);
      await page.keyboard.press('[');
      await assertTitle(page, LONG);
    }
  },
  {
    name: 'a link inside a Wiki article',
    width: WIDE,
    async run(page, origin) {
      await open(page, `${origin}/wiki/lumen-harbour`);
      await page
        .locator('[data-wiki-article] a[href="/wiki/beacon-ridge"]')
        .last()
        .click();
      await assertTitle(page, '/wiki/beacon-ridge');
      await assertTabInArticle(page);
    }
  },
  {
    name: 'a page in another layout',
    width: WIDE,
    async run(page, origin) {
      await open(page, `${origin}/docs/versions`);
      await page
        .locator('header')
        .first()
        .getByRole('button', { name: 'Menu', exact: true })
        .click();
      await page
        .getByRole('menuitem', { name: 'Changelog', exact: true })
        .click();
      await assertTitle(page, '/changelog');
    }
  },
  {
    name: 'a page from the phone menu',
    width: PHONE,
    async run(page, origin) {
      await open(page, `${origin}/docs/versions`);
      await page.getByRole('button', { name: 'Open navigation' }).click();
      await page
        .getByRole('dialog')
        .getByRole('link', { name: 'Comparison table' })
        .click();
      await assertTitle(page, '/docs/comparison');
    }
  },
  {
    name: 'a page change that keeps the component',
    width: WIDE,
    async run(page, origin) {
      await open(page, `${origin}/docs/versions`);
      await page.evaluate(() => {
        const { $router } = (document.querySelector('#__nuxt') as NuxtRoot)
          .__vue_app__.config.globalProperties;
        for (const { meta } of $router.getRoutes()) meta.key = 'fixed';
      });
      await push(page, '/docs/source');
      await assertTitle(page, '/docs/source');
      await push(page, '/docs/images');
      await assertTitle(page, '/docs/images');
    }
  },
  {
    name: 'the first load',
    width: WIDE,
    async run(page, origin) {
      for (const path of ['/docs/images', '/docs/images#an-animation']) {
        // From another document: a new hash alone loads nothing.
        await page.goto('about:blank');
        await open(page, origin + path);
        assert.equal((await read(page)).active, 'no element', path);
      }
    }
  },
  {
    name: 'a query-only change on a scrolled page',
    width: WIDE,
    async run(page, origin) {
      await open(page, `${origin}/docs/images`);
      await contents(page).locator('a').first().focus();
      await scrollTo(page, 1500);
      const before = await read(page);
      await page.evaluate(() => {
        const { $router } = (document.querySelector('#__nuxt') as NuxtRoot)
          .__vue_app__.config.globalProperties;
        return $router.push({ query: { shade: 'dark' } });
      });
      await settled(page);
      assert.ok(page.url().endsWith('?shade=dark'));
      assert.deepEqual(await read(page), before);
    }
  },
  {
    name: 'a change of the query that keeps the heading',
    width: WIDE,
    async run(page, origin) {
      await open(page, origin + LONG);
      await push(page, `${LONG}#${LATE}`);
      await assertContinues(page, LATE);
      await contents(page).locator('a').first().focus();
      const { active } = await read(page);
      await page.evaluate((id) => {
        const { $router } = (document.querySelector('#__nuxt') as NuxtRoot)
          .__vue_app__.config.globalProperties;
        return $router.push({ query: { shade: 'dark' }, hash: `#${id}` });
      }, LATE);
      await settled(page);
      assert.ok(page.url().endsWith(`?shade=dark#${LATE}`));
      assert.equal((await read(page)).active, active);
    }
  },
  {
    name: 'a heading on another page',
    width: WIDE,
    async run(page, origin) {
      await open(page, `${origin}/docs/versions`);
      await search(page, 'wrapper', /^\s*A wrapper that/);
      await page.waitForURL((url) => url.pathname === LONG);
      await assertContinues(page, LATE);
      // Nothing to jump to, so it is a page change like any other.
      await push(page, '/docs/versions#nowhere');
      await assertTitle(page, '/docs/versions');
    }
  },
  {
    name: 'Back and Forward',
    width: WIDE,
    async run(page, origin) {
      await loadLate(page);
      await open(page, origin + LONG);
      await scrollTo(page, 1300);
      await push(page, ARTICLE);
      await assertTitle(page, ARTICLE);
      await scrollTo(page, 360);
      await page.goBack();
      await assertRestored(page, LONG, 1300);
      await scrollTo(page, 0);
      await page.goForward();
      await assertRestored(page, ARTICLE, 360);
      await page.goBack();
      await assertTitle(page, LONG);
    }
  },
  {
    name: 'Back to a page left below the heading it was opened at',
    width: WIDE,
    async run(page, origin) {
      await open(page, `${origin}/docs/versions`);
      await push(page, `${LONG}#a-tab-without-a-label`);
      await assertContinues(page, 'a-tab-without-a-label');
      await scrollTo(page, 1900);
      await push(page, '/docs/versions');
      await assertTitle(page, '/docs/versions');
      await page.goBack();
      await assertRestored(page, LONG, 1900);
    }
  },
  {
    name: 'Back and Forward to the top of a page opened at a heading',
    width: WIDE,
    async run(page, origin) {
      await open(page, `${origin}/docs/versions`);
      await push(page, `${LONG}#${LATE}`);
      await assertContinues(page, LATE);
      await scrollTo(page, 0);
      await page.goBack();
      await assertTitle(page, '/docs/versions');
      await page.goForward();
      await assertTop(page, LONG);
      await push(page, '/docs/comparison');
      await assertTitle(page, '/docs/comparison');
      await page.goBack();
      await assertTop(page, LONG);
    }
  },
  {
    name: 'Back and Forward on the same page',
    width: WIDE,
    async run(page, origin) {
      await open(page, origin + LONG);
      await scrollTo(page, 600);
      await search(page, 'wrapper', /^\s*A wrapper that/);
      await assertContinues(page, LATE);
      await page.goBack();
      await page.waitForURL((url) => !url.hash);
      await assertRestored(page, LONG, 600);
      await page.goForward();
      await assertContinues(page, LATE);
    }
  },
  {
    name: 'Back and Forward to the top of the same page',
    width: WIDE,
    async run(page, origin) {
      await open(page, origin + LONG);
      const byContents = () => jump(page, contents(page), 'pointer');
      const bySearch = async () => {
        await search(page, 'wrapper', /^\s*A wrapper that/);
        return LATE;
      };
      for (const follow of [byContents, bySearch]) {
        const id = await follow();
        await assertContinues(page, id);
        await page.goBack();
        await page.waitForURL((url) => !url.hash);
        await assertTop(page, LONG);
        await page.goForward();
        await assertContinues(page, id);
        await page.goBack();
        await page.waitForURL((url) => !url.hash);
        await assertTop(page, LONG);
      }
    }
  },
  {
    name: 'Back to the top of the same page while the outline is open',
    width: PHONE,
    async run(page, origin) {
      await open(page, origin + LONG);
      await assertContinues(
        page,
        await jump(page, await openOutline(page), 'pointer')
      );
      await openOutline(page);
      await page.goBack();
      await page.waitForURL((url) => !url.hash);
      await assertTop(page, LONG);
    }
  },
  {
    // The browser reports a followed `#heading` link as it reports Back.
    name: 'a jump on a page without room to scroll',
    width: WIDE,
    async run(page, origin) {
      await page.setViewportSize({ width: WIDE, height: 6000 });
      await open(page, origin + LONG);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollHeight <= innerHeight
        ),
        'the page has no room to scroll'
      );
      const id = await jump(page, contents(page), 'pointer');
      await page.waitForURL((url) => decodeURIComponent(url.hash) === `#${id}`);
      await settled(page);
      assert.equal(
        await page.evaluate(() => document.activeElement!.id),
        id,
        `#${id} has focus, not ${(await read(page)).active}`
      );
    }
  },
  {
    name: 'Back while the outline or the menu is open',
    width: PHONE,
    async run(page, origin) {
      await open(page, origin + LONG);
      await scrollTo(page, 800);
      await push(page, `${LONG}#${LATE}`);
      await assertContinues(page, LATE);
      await openOutline(page);
      await page.goBack();
      await page.waitForURL((url) => !url.hash);
      await assertRestored(page, LONG, 800);
      await push(page, '/docs/versions');
      await assertTitle(page, '/docs/versions');
      await page.getByRole('button', { name: 'Open navigation' }).click();
      await page.getByRole('dialog').waitFor();
      await page.goBack();
      await assertRestored(page, LONG, 800);
    }
  },
  {
    name: 'Back into a section with no heading in view',
    width: WIDE,
    async run(page, origin) {
      await page.setViewportSize({ width: WIDE, height: 300 });
      await open(page, origin + LONG);
      await scrollTo(page, 1730);
      await push(page, '/docs/versions');
      await assertTitle(page, '/docs/versions');
      await page.goBack();
      await assertElementInView(page, LONG, 1730);
    }
  },
  {
    // The first element in view there is the table's inert copy of its header.
    name: 'Back into a comparison table',
    width: PHONE,
    async run(page, origin) {
      await open(page, `${origin}/docs/comparison`);
      for (const top of [450, 596]) {
        await scrollTo(page, top);
        await push(page, '/docs/versions');
        await assertTitle(page, '/docs/versions');
        await page.goBack();
        await assertElementInView(page, '/docs/comparison', top);
      }
    }
  },
  {
    name: 'quick navigations in a row',
    width: WIDE,
    async run(page, origin) {
      await open(page, `${origin}/docs/versions`);
      await page.evaluate(() => {
        const titles: string[] = [];
        Object.assign(window, { titles });
        document.addEventListener('focusin', ({ target }) => {
          if ((target as Element).matches('h1'))
            titles.push((target as Element).textContent!.trim());
        });
      });
      await push(page, '/docs/images', '/docs/source', '/docs/comparison');
      await assertTitle(page, '/docs/comparison');
      assert.equal(
        await page.evaluate(
          () => (window as unknown as { titles: string[] }).titles.length
        ),
        1,
        'only the page shown at the end takes focus'
      );
    }
  }
];

/** Where keyboard focus is after a jump, a page change and Back (#638). */
export async function checkDemoFocus(browser: Browser, origin: string) {
  const failures: string[] = [];
  const journey = async ({ name, width, run }: Case) => {
    const context = await browser.newContext({
      viewport: { width, height: 900 }
    });
    try {
      // Closed, the notice does not push the page down after hydration.
      await context.addInitScript(() =>
        localStorage.setItem('duxt:announcements', '["demo-notice"]')
      );
      const page = await context.newPage();
      page.setDefaultTimeout(15_000);
      watchLoading(page);
      await run(page, origin);
    } catch (error) {
      failures.push(`${name} (${width}px): ${(error as Error).message}`);
    } finally {
      await context.close();
    }
  };
  await Promise.all(CASES.map(journey));
  assert.deepEqual(failures, [], `Focus:\n${failures.join('\n')}`);
  console.log(
    `Demo focus: ${CASES.length} journeys keep focus with the reader, after a jump, a page change and Back.`
  );
}
