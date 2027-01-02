import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright-core';
import { hydrated } from './browser.ts';

const PREVIEW = '[data-demo-theme-preview]';

/** What each axis is meant to change, as the browser draws it. */
function read(page: Page) {
  return page.locator(PREVIEW).evaluate((box) => {
    const style = (selector: string) =>
      getComputedStyle(box.querySelector(selector)!);
    /** The colour of the first span that holds exactly this text. */
    const token = (root: string, text: string) => {
      const span = [...box.querySelectorAll(`${root} span`)].find(
        (entry) => !entry.children.length && entry.textContent!.trim() === text
      );
      return span ? getComputedStyle(span).color : undefined;
    };
    return {
      base: style('p').color,
      accent: style('[data-slot="button"], button').backgroundColor,
      radius: style('.bg-card').borderRadius,
      body: style('p').fontFamily,
      heading: style('h2').fontFamily,
      codeFont: style('.duxt-code-body code').fontFamily,
      readingWidth: getComputedStyle(box).maxWidth,
      density: style('.bg-card').paddingTop,
      activeItem: style('a[aria-current="page"]').backgroundColor,
      code: token('.duxt-code-body', "'POST'"),
      editor: token('.cm-content', '"north-3"'),
      page: getComputedStyle(document.documentElement).getPropertyValue(
        '--primary'
      ),
      title: getComputedStyle(document.querySelector('main h1')!).fontFamily
    };
  });
}

type Drawn = Awaited<ReturnType<typeof read>>;

/** Wait until the box draws something `test` accepts; the code pair loads. */
async function settled(
  page: Page,
  test: (drawn: Drawn) => boolean,
  what: string
) {
  const deadline = Date.now() + 15_000;
  for (;;) {
    const drawn = await read(page);
    if (test(drawn)) return drawn;
    if (Date.now() > deadline)
      throw new Error(`${what}: ${JSON.stringify(drawn)}`);
    await page.waitForTimeout(50);
  }
}

const AXES = [
  'base',
  'accent',
  'radius',
  'body',
  'heading',
  'codeFont',
  'code',
  'readingWidth',
  'density',
  'activeItem'
] as const;

async function checkMode(
  browser: Browser,
  origin: string,
  colorScheme: 'light' | 'dark'
) {
  const context = await browser.newContext({
    locale: 'en-GB',
    colorScheme,
    // Without it a button is read halfway between two colours.
    reducedMotion: 'reduce',
    viewport: { width: 1280, height: 900 }
  });
  try {
    const page = await context.newPage();
    const foreign = new Set<string>();
    page.on('request', (request) => {
      if (request.resourceType() !== 'font') return;
      const url = new URL(request.url());
      if (url.protocol !== 'data:' && url.origin !== origin)
        foreign.add(url.href);
    });
    const open = async () => {
      const response = await page.goto(`${origin}/docs/theme`);
      assert.equal(response?.status(), 200, '/docs/theme');
      await hydrated(page);
      return settled(
        page,
        ({ code, editor }) => Boolean(code && editor),
        `${colorScheme}: the sample and the editor are coloured`
      );
    };
    const initial = await open();
    assert.equal(
      await page.evaluate(() =>
        document.documentElement.classList.contains('dark')
      ),
      colorScheme === 'dark',
      colorScheme
    );
    assert.equal(
      initial.code,
      initial.editor,
      `${colorScheme}: fences and the editor share their colours`
    );

    const reset = page.getByRole('button', { name: 'Reset', exact: true });
    assert.ok(await reset.isDisabled(), 'Nothing to reset at first');

    for (const axis of AXES) {
      const select = page.locator(`[data-demo-theme] select[name="${axis}"]`);
      const first = await select.inputValue();
      const names = await select
        .locator('option')
        .evaluateAll((options) =>
          options.map((option) => (option as HTMLOptionElement).value)
        );

      const seen = new Map([[initial[axis], first]]);
      for (const name of names) {
        if (name === first) continue;
        await select.selectOption(name);
        const where = `${colorScheme}: ${axis} ${name}`;
        const drawn = await settled(
          page,
          (now) =>
            !seen.has(now[axis]) &&
            (axis !== 'code' || now.code === now.editor),
          `${where} looks like another choice`
        );
        seen.set(drawn[axis], name);
        assert.equal(drawn.page, initial.page, `${where} left the preview`);
        assert.equal(drawn.title, initial.title, `${where} left the preview`);
        if (axis === 'body' || axis === 'heading' || axis === 'codeFont') {
          const family = /^"?([^",]+)/.exec(drawn[axis]!)![1]!;
          assert.equal(
            family.toLowerCase(),
            `${name.replaceAll('-', ' ')} variable`,
            where
          );
          assert.ok(
            await page.evaluate(
              async (font) =>
                (await document.fonts.load(`1em "${font}"`)).length > 0,
              family
            ),
            `${where}: ${family} has a font file`
          );
          for (const other of ['body', 'heading', 'codeFont', 'code'] as const)
            if (other !== axis)
              assert.equal(drawn[other], initial[other], `${where}: ${other}`);
        }
      }
      assert.equal(seen.size, names.length, `${colorScheme}: ${axis}`);

      await reset.click();
      const restored = await settled(
        page,
        (now) => now[axis] === initial[axis],
        `${colorScheme}: Reset restores ${axis}`
      );
      assert.deepEqual(restored, initial, `${colorScheme}: ${axis} reset`);
    }

    // The mode the reader switches to applies to a choice already made.
    await page.locator('select[name="accent"]').selectOption('violet');
    const { accent } = await settled(
      page,
      (now) => now.accent !== initial.accent,
      `${colorScheme}: violet`
    );
    await page.emulateMedia({
      colorScheme: colorScheme === 'dark' ? 'light' : 'dark'
    });
    await settled(
      page,
      (now) => now.accent !== accent && now.page !== initial.page,
      `${colorScheme}: violet follows the mode`
    );
    await page.emulateMedia({ colorScheme });

    assert.deepEqual(await open(), initial, `${colorScheme}: after a reload`);
    assert.equal(
      new URL(page.url()).search,
      '',
      'The choice stays out of the URL'
    );
    assert.deepEqual([...foreign], [], 'Fonts come from the site itself');
  } finally {
    await context.close();
  }
}

/** The demo's preview of `duxt.theme` switches every axis in both modes. */
export async function checkDemoTheme(browser: Browser, origin: string) {
  await checkMode(browser, origin, 'light');
  await checkMode(browser, origin, 'dark');
  console.log(
    'Demo theme: every preset changes the preview alone, in both modes, and Reset restores it.'
  );
}
