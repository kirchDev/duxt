import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import type {
  Browser,
  BrowserContext,
  BrowserContextOptions,
  Frame
} from 'playwright-core';
import { createLabels } from '../app/create/labels.ts';
import { createMessages, fillMessage } from '../app/create/messages.ts';
import { hydrated, withClipboard, type Page } from './browser.ts';
import { eventsIn, type Sent } from './posthog.ts';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

const FRAMED = '/customization/theme';
const TIMEOUT = 30_000;
const LOCALES = [
  'en-GB',
  'en-US',
  'de-DE',
  'es-ES',
  'fr-FR',
  'pt-PT',
  'pt-BR'
] as const;
const MODES = ['light', 'dark'] as const;
type Mode = (typeof MODES)[number];

const THEME = 'Switch to dark theme';
const text = createMessages('en-GB');
/** Both pass on every base. */
const OWN = { light: '#4f46e5', dark: '#818cf8' };
const OWN_DRAWN = { light: 'rgb(79, 70, 229)', dark: 'rgb(129, 140, 248)' };
/** What `duxt.theme` is on a site that does not set it. */
const DEFAULT_ENTRY = `theme: {
  base: 'neutral',
  accent: undefined,
  radius: 'md',
  font: { body: 'system', heading: 'system' },
  code: 'github'
},`;

/** `--foreground` of three base colours in light. */
const TEXT_COLOURS = {
  slate: 'oklch(0.129 0.042 264.695)',
  zinc: 'oklch(0.141 0.005 285.823)',
  stone: 'oklch(0.147 0.004 49.25)'
};

type Requests = { url: string; type: string }[];

const LABEL = createLabels['en-GB'];
/** In the code of `/showcase`, the entry beside this one in the header. */
const NEIGHBOUR = 'ShowcaseScene';
/** Something only this part of `/create` and its frame contains. */
const PARTS = {
  'the controls': 'create-custom-hint',
  ...Object.fromEntries(
    ['en-GB', 'de-DE', 'es-ES', 'fr-FR', 'pt-PT'].map((locale) => [
      `the ${locale} texts`,
      createMessages(locale).outputIntro
    ])
  ),
  'the code of the frame': 'create-code-',
  'the fonts': '@font-face{font-family:Inter Variable'
};

const bodies = new Map<string, Promise<string>>();
/** The scripts and stylesheets among some requests, in advance or not. */
const loaded = (requests: Requests) =>
  Promise.all(
    [...new Set(requests.map(({ url }) => url))]
      .filter((url) => /\.(?:js|css)$/.test(new URL(url).pathname))
      .map(async (url) => {
        const body =
          bodies.get(url) ?? fetch(url).then((response) => response.text());
        bodies.set(url, body);
        return { url, body: await body };
      })
  );

/** Waits until a page has what it fetches in advance, `sign` included. */
async function fetchedAhead(requests: Requests, sign: string) {
  const deadline = Date.now() + TIMEOUT;
  let seen = -1;
  while (Date.now() < deadline) {
    const files = await loaded(requests);
    if (
      requests.length === seen &&
      files.some(({ body }) => body.includes(sign))
    )
      return files;
    seen = requests.length;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return assert.fail(`No page behind a visible link has "${sign}"`);
}

/** Names a control by its axis and its option. */
const option = (page: Page, axis: string, name: string) =>
  page
    .locator(`[data-create-axis="${axis}"]`)
    .getByRole('button', { name, exact: true });
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
const field = (page: Page, mode: Mode) =>
  page.getByRole('textbox', { name: text[mode], exact: true });
const output = async (page: Page, name: string) =>
  (await page.getByRole('region', { name, exact: true }).textContent()) ?? '';
const entry = (page: Page) => output(page, 'app/app.config.ts');

/**
 * Everything a reader sees of a page that a theme can change. An icon counts as
 * a whole: its shapes inherit its colour, and they may arrive at any time.
 */
function look(page: Page | Frame) {
  return page.evaluate(async () => {
    await Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation instanceof CSSTransition)
        .map((animation) => animation.finished.catch(() => {}))
    );
    const seen: string[] = [];
    for (const element of document.body.querySelectorAll('*')) {
      if (element.parentElement?.closest('svg')) continue;
      const { top, bottom, width } = element.getBoundingClientRect();
      if (bottom <= 0 || top >= innerHeight || !width) continue;
      const style = getComputedStyle(element);
      seen.push(
        [
          style.color,
          style.backgroundColor,
          style.borderTopColor,
          style.borderTopLeftRadius,
          style.fontFamily
        ].join()
      );
    }
    return seen.join('\n');
  });
}

/** Waits until the frame looks different, and says how it looks then. */
async function changed(frame: Frame, before: string, what: string) {
  const deadline = Date.now() + TIMEOUT;
  while (Date.now() < deadline) {
    const now = await look(frame);
    if (now !== before) return now;
    await frame.waitForTimeout(25);
  }
  return assert.fail(`${what} changes nothing a reader sees`);
}

/** One token as the browser draws it. */
const token = (page: Page | Frame, name: string) =>
  page.evaluate((name) => {
    const probe = document.body.appendChild(document.createElement('span'));
    probe.style.color = `var(--${name})`;
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  }, name);

/** The theme of the page around the frame. */
const site = (page: Page) =>
  page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    return {
      tokens: ['background', 'foreground', 'primary', 'ring', 'radius'].map(
        (name) => root.getPropertyValue(`--${name}`)
      ),
      font: getComputedStyle(document.querySelector('h1')!).fontFamily,
      sheets: document.adoptedStyleSheets.length
    };
  });

/** Every block of code: its text, and the colour of each visible character. */
const codeColours = (page: Page | Frame) =>
  page.evaluate(() =>
    [...document.querySelectorAll('pre code')].map((block) => {
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      const colours: string[] = [];
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        const { color } = getComputedStyle(node.parentElement!);
        for (const character of node.data)
          if (character.trim()) colours.push(color);
      }
      return { text: block.textContent, colours };
    })
  );

const isDark = (page: Page | Frame) =>
  page.evaluate(() => document.documentElement.classList.contains('dark'));

/** Everything the browser keeps of a visit. */
const kept = async (page: Page) => ({
  url: page.url(),
  cookies: (await page.context().cookies()).map(
    ({ name, value }) => `${name}=${value}`
  ),
  stores: await page.evaluate(() => [
    { ...localStorage },
    { ...sessionStorage }
  ])
});

/** What was kept before the reader did anything. */
async function untouched(page: Page) {
  // Every page of the site writes the mode it found, once it is idle.
  await page.waitForFunction(
    () => localStorage.getItem('nuxt-color-mode') === 'system',
    undefined,
    { timeout: TIMEOUT }
  );
  return kept(page);
}

async function previewOf(page: Page) {
  await page
    .locator('[data-create-status="ready"]')
    .waitFor({ timeout: TIMEOUT });
  const element = page.locator('[data-create-preview] iframe');
  const frame = await (await element.elementHandle())!.contentFrame();
  assert.ok(frame, 'The preview is a frame');
  return frame;
}

async function setMode(page: Page, frame: Frame, mode: Mode) {
  await button(page, text[mode]).click();
  await frame.waitForFunction(
    (dark) => document.documentElement.classList.contains('dark') === dark,
    mode === 'dark',
    { timeout: TIMEOUT }
  );
}

/** One browser context, closed again however the visit ends. */
async function visiting(
  browser: Browser,
  origin: string,
  options: BrowserContextOptions,
  run: (visit: Awaited<ReturnType<typeof prepare>>) => Promise<void>
) {
  const context = await browser.newContext({
    locale: 'en-GB',
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
    ...options
  });
  try {
    const visit = await prepare(context, origin);
    try {
      await run(visit);
    } finally {
      visit.releaseIcons();
    }
  } finally {
    await context.close();
  }
}

async function prepare(context: BrowserContext, origin: string) {
  const problems: string[] = [];
  const sent: Sent[] = [];
  /** What the framed page asked of the analytics path. */
  const framed: string[] = [];
  const requests: Requests = [];
  context.on('request', (request) => {
    requests.push({ url: request.url(), type: request.resourceType() });
    if (
      request.url().includes('/posthog-fixture') &&
      request.frame().parentFrame()
    )
      framed.push(request.url());
  });
  await context.route('**/posthog-fixture/**', async (route) => {
    sent.push(...eventsIn(route.request().postData()));
    await route.fulfill({ json: { status: 1 } });
  });
  const tab = async (path: string) => {
    const page = await context.newPage();
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      if (/hydration/i.test(message.text())) problems.push(message.text());
    });
    const response = await page.goto(origin + path);
    assert.equal(response?.status(), 200, path);
    await hydrated(page);
    return page;
  };
  let releaseIcons = () => {};
  /** The frame gets no icon it asks for from now on until they are released. */
  const holdIcons = async () => {
    const released = new Promise<void>((resolve) => {
      releaseIcons = resolve;
    });
    await context.route('**/api/_nuxt_icon/**', async (route) => {
      if (route.request().frame().parentFrame()) await released;
      // The page may have closed or dropped the request meanwhile.
      await route.continue().catch(() => undefined);
    });
  };
  return {
    context,
    tab,
    problems,
    sent,
    framed,
    requests,
    holdIcons,
    releaseIcons: () => releaseIcons()
  };
}

/** Seven addresses, answered with the page's own text already in the HTML. */
async function checkLocales(origin: string) {
  const titles = await Promise.all(
    LOCALES.map(async (locale) => {
      const path = locale === 'en-GB' ? '/create' : `/${locale}/create`;
      const response = await fetch(origin + path);
      assert.equal(response.status, 200, path);
      const { document } = new JSDOM(await response.text()).window;
      const texts = createMessages(locale);
      assert.equal(document.documentElement.lang, locale, path);
      const title = document.querySelector('h1')?.textContent.trim();
      assert.equal(title, texts.title, path);
      const groups = [...document.querySelectorAll('form [role="group"]')];
      assert.deepEqual(
        groups.map((group) => group.getAttribute('aria-label')),
        [
          texts.base,
          texts.accent,
          texts.radius,
          texts.body,
          texts.heading,
          texts.code
        ],
        `${path}: a translated control for every axis`
      );
      assert.ok(
        document.querySelector(
          `header a[href="${path}"], nav a[href="${path}"]`
        ),
        `${path}: linked from the navigation`
      );
      const outputs = [...document.querySelectorAll('main pre')].map(
        (block) => block.textContent
      );
      assert.deepEqual(
        outputs,
        [
          'npm create nuxt@latest my-docs -- -t gh:kirchDev/duxt/starters/default',
          DEFAULT_ENTRY
        ],
        `${path}: the same command and names in every language`
      );
      return title;
    })
  );
  assert.equal(new Set(titles).size, 5, `Five languages: ${titles.join()}`);
}

/** Every option of every axis, in both modes, on a page that never reloads. */
async function checkAxes(browser: Browser, origin: string) {
  await visiting(browser, origin, { colorScheme: 'light' }, async (visit) => {
    // The page the frame shows, as a reader of the documentation meets it.
    const plain = await visit.tab(FRAMED);
    const published: Partial<
      Record<Mode, Awaited<ReturnType<typeof codeColours>>>
    > = {};
    for (const mode of MODES) {
      await plain.emulateMedia({ colorScheme: mode });
      await plain.waitForFunction(
        (dark) => document.documentElement.classList.contains('dark') === dark,
        mode === 'dark'
      );
      published[mode] = await codeColours(plain);
    }
    assert.ok(published.light!.length > 1, `${FRAMED} has code`);
    assert.notDeepEqual(published.light, published.dark);
    assert.deepEqual(
      await plain.evaluate(() =>
        [...document.fonts]
          .map(({ family }) => family)
          .filter((family) => /Inter|Geist/.test(family))
      ),
      [],
      'A documentation page does not get the fonts of the preview'
    );
    // The page of the link beside it is here, so this one had its turn as well.
    const early = await fetchedAhead(visit.requests, NEIGHBOUR);
    assert.deepEqual(
      visit.requests.filter(({ url }) => url.includes('/create')),
      [],
      'A documentation page asks for nothing below /create'
    );
    for (const [what, sign] of Object.entries(PARTS))
      assert.deepEqual(
        early.filter(({ body }) => body.includes(sign)).map(({ url }) => url),
        [],
        `A documentation page does not download ${what} of /create`
      );

    // They come once a reader goes there.
    await plain.locator('header').getByRole('link', { name: LABEL }).click();
    await plain.getByRole('heading', { name: text.title, level: 1 }).waitFor();
    await previewOf(plain);
    await plain.close();
    const late = await loaded(visit.requests);
    for (const [what, sign] of Object.entries(PARTS))
      assert.ok(
        late.some(({ body }) => body.includes(sign)),
        `/create downloads ${what}: "${sign}" still names it`
      );
    visit.requests.length = 0;

    // The first change of the mode fetches the icon of the framed switch.
    await visit.holdIcons();
    const page = await visit.tab('/create?fixture-posthog=cookieless');
    const before = await untouched(page);
    const frame = await previewOf(page);
    assert.equal(
      new URL(frame.url()).pathname,
      FRAMED,
      'The published page is in the frame'
    );
    assert.equal(
      await page.evaluate(() => scrollY),
      0,
      'The page around the frame stays at its top'
    );
    await frame.evaluate(() => {
      (window as { sameLoad?: boolean }).sameLoad = true;
    });
    assert.deepEqual(
      await frame.evaluate(() => {
        const shown = (selector: string) =>
          [...document.querySelectorAll(selector)].some((element) => {
            const { top, bottom, left, right, width, height } =
              element.getBoundingClientRect();
            return (
              width > 0 &&
              height > 0 &&
              top >= 0 &&
              left >= 0 &&
              bottom <= innerHeight + 1 &&
              right <= innerWidth &&
              element.checkVisibility({ visibilityProperty: true })
            );
          });
        return {
          sidebar: shown('[data-duxt-sidebar] a'),
          contents: shown('aside a[href^="#"], nav a[href^="#"]'),
          code: shown('main pre'),
          note: shown('main [data-slot="alert"]'),
          search: [...document.querySelectorAll('button')].some(
            (button) =>
              button.textContent.trim().startsWith('Search') &&
              button.checkVisibility() &&
              button.getBoundingClientRect().top >= 0
          )
        };
      }),
      { sidebar: true, contents: true, code: true, note: true, search: true },
      'The parts a theme changes are visible together'
    );

    const outside = await site(page);
    for (const mode of MODES) {
      await setMode(page, frame, mode);
      assert.deepEqual(
        await codeColours(frame),
        published[mode],
        `${mode}: prepared code reads and looks like the published page`
      );
    }
    assert.equal(await isDark(page), false, 'The site keeps its own mode');

    for (const mode of [...MODES].reverse()) {
      await setMode(page, frame, mode);
      const start = await look(frame);
      // From here on an icon arrives late on every run, not only on a slow one.
      visit.releaseIcons();
      for (const axis of [
        'base',
        'accent',
        'radius',
        'body',
        'heading',
        'code'
      ]) {
        const names = await page
          .locator(`[data-create-axis="${axis}"] button`)
          .allTextContents();
        const seen = new Map<string, string>();
        let last = start;
        for (const name of names.map((name) => name.trim())) {
          if (name === text.custom) continue;
          const control = option(page, axis, name);
          if ((await control.getAttribute('aria-pressed')) === 'false') {
            await control.click();
            last = await changed(frame, last, `${mode}, ${axis}: ${name}`);
          }
          assert.equal(
            seen.get(last),
            undefined,
            `${mode}, ${axis}: ${name} has a look of its own`
          );
          seen.set(last, name);
        }
        assert.ok(seen.size > 2, `${axis} has presets`);
        await button(page, text.reset).click();
        const what = `${mode}: reset after ${axis}`;
        assert.ok(
          (await changed(frame, last, what)) === start,
          `${what} restores the defaults`
        );
      }
    }
    assert.ok(
      await frame.evaluate(
        () => (window as { sameLoad?: boolean }).sameLoad === true
      ),
      'The frame was never loaded again'
    );
    assert.deepEqual(await site(page), outside, 'Only the frame changes');

    // The framed page's own switch and the control are one.
    await frame.locator('header').getByRole('button', { name: THEME }).click();
    await page.waitForFunction(
      (name) =>
        [...document.querySelectorAll('button[aria-pressed="true"]')].some(
          (button) => button.textContent.trim() === name
        ),
      text.dark,
      { timeout: TIMEOUT }
    );
    assert.ok(await isDark(frame), 'The switch in the frame works');

    assert.deepEqual(
      await kept(page),
      before,
      'Nothing is stored or put in the URL'
    );

    const fonts = visit.requests.filter(({ type }) => type === 'font');
    assert.ok(
      fonts.some(({ url }) => /inter/i.test(url)) &&
        fonts.some(({ url }) => /geist/i.test(url)),
      'Both fonts are drawn from files'
    );
    for (const { url } of visit.requests)
      assert.ok(
        url.startsWith(origin) ||
          url.startsWith('data:') ||
          url.startsWith('blob:'),
        `${url} is not from another host`
      );
    const scripts = [
      ...new Set(
        visit.requests
          .filter(({ type }) => type === 'script')
          .map(({ url }) => url)
      )
    ];
    const highlighters = await Promise.all(
      scripts.map(async (url) =>
        (await (await fetch(url)).text()).includes('ShikiError') ? [url] : []
      )
    );
    assert.deepEqual(highlighters.flat(), [], 'No highlighter is loaded');

    assert.deepEqual(visit.framed, [], 'The frame reports nothing');
    assert.deepEqual(
      visit.sent
        .filter(({ event }) => event === '$pageview')
        .map(({ properties }) => properties.$pathname),
      ['/create'],
      'One visit is one page view'
    );
    assert.deepEqual(visit.problems, []);
  });
}

/** A colour of the reader's own, and everything that must not outlive it. */
async function checkSelection(browser: Browser, origin: string) {
  const options: BrowserContextOptions = {
    colorScheme: 'dark',
    permissions: ['clipboard-read', 'clipboard-write']
  };
  await visiting(browser, origin, options, async (visit) => {
    const page = await visit.tab('/create');
    const before = await untouched(page);
    const frame = await previewOf(page);
    assert.ok(
      await isDark(frame),
      'The preview starts in the mode of the page'
    );
    const start = await look(frame);
    const problem = page.locator('#create-accent-problem');
    const enter = async (light: string, dark: string) => {
      await field(page, 'light').fill(light);
      await field(page, 'dark').fill(dark);
    };
    const refused = async (message: string, what: string) => {
      await problem.getByText(message, { exact: false }).waitFor();
      assert.equal(await entry(page), accepted, `${what}: the output stays`);
      assert.ok((await look(frame)) === drawn, `${what}: the preview stays`);
    };

    // By keyboard alone.
    await option(page, 'accent', text.none).focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    assert.equal(
      await option(page, 'accent', 'red').getAttribute('aria-pressed'),
      'true',
      'Tab and Enter choose the next option'
    );
    const drawn = await changed(frame, start, 'red');
    const accepted = await entry(page);
    assert.match(accepted, /accent: 'red'/);

    await option(page, 'accent', text.custom).click();
    const reason = (key: 'incomplete' | 'invalid', modes: string) =>
      fillMessage(text[key], { modes });
    const contrast = (modes: string) =>
      fillMessage(text.contrast, { modes }).split('{ratio}')[0]!;
    const both = fillMessage(text.and, { light: text.light, dark: text.dark });
    await refused(reason('incomplete', both), 'Nothing entered');
    await enter(OWN.light, '');
    await refused(reason('incomplete', text.dark), 'One mode entered');
    await enter('indigo', OWN.dark);
    await refused(reason('invalid', text.light), 'Not a colour');
    await enter('#ffff00', OWN.dark);
    await refused(contrast(text.light), 'Too pale in light');
    assert.equal(
      await field(page, 'light').getAttribute('aria-invalid'),
      'true'
    );
    await accessible(page);
    // The dark one first: with both of `OWN` the pair would be accepted.
    await field(page, 'dark').fill('#222222');
    await field(page, 'light').fill(OWN.light);
    await refused(contrast(text.dark), 'Too dark in dark');

    await field(page, 'dark').fill(OWN.dark);
    await changed(frame, drawn, 'A custom accent');
    assert.equal((await problem.textContent())?.trim(), '');
    for (const mode of MODES) {
      await setMode(page, frame, mode);
      assert.equal(await token(frame, 'primary'), OWN_DRAWN[mode], mode);
    }
    assert.ok(
      (await entry(page)).includes(
        `accent: { light: '${OWN.light}', dark: '${OWN.dark}' },`
      )
    );
    const css = await output(page, 'app/assets/css/main.css');
    assert.match(css, /^:root \{[^}]*--primary: #4f46e5;/);
    assert.match(css, /\.dark \{[^}]*--primary: #818cf8;/);
    assert.equal(
      await output(page, 'nuxt.config.ts'),
      "css: ['~/assets/css/main.css'],"
    );

    // Copied as shown, and still there to select when the browser refuses.
    await withClipboard(async () => {
      await button(
        page,
        fillMessage(text.copy, { name: 'app/app.config.ts' })
      ).click();
      await page.waitForFunction(
        async (entry) => (await navigator.clipboard.readText()) === entry,
        await entry(page),
        { timeout: TIMEOUT }
      );
    });
    await page.evaluate(() => {
      navigator.clipboard.writeText = () =>
        Promise.reject(new Error('refused'));
    });
    await button(
      page,
      fillMessage(text.copy, { name: 'nuxt.config.ts' })
    ).click();
    await page.locator('[data-sonner-toast][data-type="error"]').waitFor();
    assert.equal(
      await page
        .getByRole('region', { name: 'nuxt.config.ts', exact: true })
        .evaluate((block) => {
          getSelection()!.selectAllChildren(block);
          return getSelection()!.toString().trim();
        }),
      "css: ['~/assets/css/main.css'],",
      'The text can be selected'
    );

    // A second tab starts at the defaults and leaves the first alone.
    const mine = await look(frame);
    const other = await visit.tab('/create');
    await previewOf(other);
    assert.equal(await entry(other), DEFAULT_ENTRY);
    await option(other, 'base', 'stone').click();
    assert.match(await entry(other), /base: 'stone'/);
    assert.ok((await look(frame)) === mine, 'Tabs do not share a selection');
    await other.close();

    // The whole selection reaches a frame that loads again, also what changed
    // while it did.
    await frame.evaluate(() => {
      (window as { sameLoad?: boolean }).sameLoad = true;
      location.reload();
    });
    await option(page, 'radius', 'lg').click();
    await frame.waitForFunction(
      () =>
        !(window as { sameLoad?: boolean }).sameLoad &&
        document.adoptedStyleSheets.length > 0,
      undefined,
      { timeout: TIMEOUT }
    );
    assert.equal(await token(frame, 'primary'), OWN_DRAWN.dark);
    assert.equal(
      await frame.evaluate(() =>
        getComputedStyle(document.documentElement)
          .getPropertyValue('--radius')
          .trim()
      ),
      '0.875rem'
    );

    // Many changes in one go end at the last of each axis.
    await button(page, text.reset).click();
    assert.equal(await entry(page), DEFAULT_ENTRY, 'Reset clears every axis');
    await option(page, 'accent', text.custom).click();
    assert.equal(await field(page, 'light').inputValue(), '', 'and the colour');
    await page.evaluate(() => {
      for (const button of document.querySelectorAll<HTMLElement>(
        '[data-create-axis] button'
      ))
        if (button.textContent.trim() !== 'Your own') button.click();
    });
    const last = await entry(page);
    assert.match(last, /base: 'gray',\n\s+accent: 'violet',\n\s+radius: 'lg'/);
    assert.match(last, /body: 'geist', heading: 'geist'/);
    const jumped = await look(frame);
    await button(page, text.reset).click();
    let slowly = await changed(frame, jumped, 'Reset');
    for (const [axis, name] of [
      ['base', 'gray'],
      ['accent', 'violet'],
      ['radius', 'lg'],
      ['body', 'geist'],
      ['heading', 'geist'],
      ['code', 'github-high-contrast']
    ] as const) {
      await option(page, axis, name).click();
      slowly = await changed(frame, slowly, `${axis}: ${name}`);
    }
    assert.ok(slowly === jumped, 'Quick changes look like slow ones');

    const shuffled = new Set<string>();
    for (let round = 0; round < 5; round++) {
      await button(page, text.shuffle).click();
      shuffled.add(await entry(page));
      assert.equal(
        await page.locator('[data-create-axis] [role="status"] span').count(),
        0,
        'Shuffle never offers a refused selection'
      );
    }
    assert.ok(shuffled.size > 1, 'Shuffle changes the selection');

    // A way out of the preview is a new tab, never a page in the frame.
    const [away] = await Promise.all([
      visit.context.waitForEvent('page', { timeout: 10_000 }),
      frame
        .locator(`[data-duxt-sidebar] a:visible:not([href$="${FRAMED}"])`)
        .first()
        .click()
    ]);
    await away.close();
    assert.equal(new URL(frame.url()).pathname, FRAMED);

    assert.deepEqual(
      await kept(page),
      before,
      'Nothing is stored or put in the URL'
    );
    await page.reload();
    await hydrated(page);
    assert.equal(await entry(page), DEFAULT_ENTRY, 'A reload starts over');
    assert.deepEqual(visit.problems, []);
  });
}

/** No frame, then one after all, and no consent banner in it. */
async function checkFailure(browser: Browser, origin: string) {
  await visiting(browser, origin, { colorScheme: 'light' }, async (visit) => {
    /** What the frame gets: nothing, another page, or this one without code. */
    let answer: 'none' | 'maintenance' | 'silent' | 'page' = 'none';
    await visit.context.route(
      ({ pathname }) => pathname.replace(/\/$/, '') === FRAMED,
      (route) => {
        if (answer === 'page') return route.continue();
        if (answer === 'none') return route.abort();
        return route.fulfill({
          status: answer === 'maintenance' ? 503 : 200,
          contentType: 'text/html',
          body:
            answer === 'maintenance' ? 'Back soon' : '<div id="__nuxt"></div>'
        });
      }
    );
    const page = await visit.tab('/create?fixture-posthog=consent');
    const banner = page.locator('[data-duxt-consent]');
    await banner.waitFor();
    /** The page says so, works on, and shows on a retry what was chosen. */
    const recovers = async (base: keyof typeof TEXT_COLOURS, what: string) => {
      await page
        .locator('[data-create-status="failed"]')
        .waitFor({ timeout: TIMEOUT });
      await page.getByText(text.failed).first().waitFor();
      await option(page, 'base', base).click();
      assert.match(
        await entry(page),
        new RegExp(`base: '${base}'`),
        `${what}: the output still works`
      );
      answer = 'page';
      await button(page, text.retry).click();
      const frame = await previewOf(page);
      assert.equal(
        await frame.evaluate(() =>
          getComputedStyle(document.documentElement)
            .getPropertyValue('--foreground')
            .trim()
        ),
        TEXT_COLOURS[base],
        `${what}: the recovered preview has the selection made without it`
      );
      return frame;
    };
    let frame = await recovers('slate', 'Never loaded');

    // Ready once says nothing about the page the frame loads next.
    const reload = () =>
      frame.evaluate(() => void setTimeout(() => location.reload()));
    answer = 'maintenance';
    await reload();
    frame = await recovers('zinc', 'Reloaded into an error page');
    // Nothing tells of a page whose code never runs but the time it takes.
    await page.evaluate((timeout) => {
      const later = window.setTimeout;
      window.setTimeout = ((run: () => void, after?: number) =>
        later(run, after === timeout ? 500 : after)) as typeof setTimeout;
    }, TIMEOUT);
    answer = 'silent';
    await reload();
    frame = await recovers('stone', 'Reloaded without its code');
    assert.ok(await banner.isVisible(), 'The page itself asks');
    assert.equal(
      await frame.locator('[data-duxt-consent]').count(),
      0,
      'The frame does not'
    );
    assert.deepEqual(visit.framed, []);
    assert.deepEqual(visit.problems, []);
  });
}

async function accessible(page: Page) {
  await page.addScriptTag({ path: axePath });
  const violations = await page.evaluate(async () => {
    const { axe } = window as unknown as {
      axe: {
        run: (
          selector: string,
          options: { iframes: boolean }
        ) => Promise<{
          violations: { id: string; nodes: { html: string }[] }[];
        }>;
      };
    };
    const { violations } = await axe.run('main', { iframes: false });
    return violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`);
  });
  assert.deepEqual(violations, [], '/create is accessible');
}

/** duxt.app's `/create` (#606): the theme controls around a framed page. */
export async function checkCreatePage(browser: Browser, origin: string) {
  await checkAxes(browser, origin);
  await checkSelection(browser, origin);
  await checkFailure(browser, origin);
  await checkLocales(origin);
  console.log(
    'Create page: 7 locales, every preset in both modes without a reload, own accent, copy, reset, shuffle, tabs, retry, and nothing kept or reported.'
  );
}
