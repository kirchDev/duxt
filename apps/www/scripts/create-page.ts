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
  'the controls': 'create-preset-error',
  ...Object.fromEntries(
    ['en-GB', 'de-DE', 'es-ES', 'fr-FR', 'pt-PT'].map((locale) => [
      `the ${locale} texts`,
      createMessages(locale).outputIntro
    ])
  ),
  'the code of the frame': 'create-code-',
  'the fonts': '@font-face{font-family:Inter Variable',
  'Geist Mono': '@font-face{font-family:Geist Mono Variable',
  'JetBrains Mono': '@font-face{font-family:JetBrains Mono Variable'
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
const readBlock = async (page: Page, name: string) =>
  (await page.getByRole('region', { name, exact: true }).textContent()) ?? '';

async function closeDialog(page: Page) {
  // The text can already be in the DOM while the dialog is taking focus.
  await page
    .locator('[role="dialog"]:focus-within')
    .waitFor({ timeout: TIMEOUT });
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
}

async function output(page: Page, name: string) {
  await button(page, text.getCode).click();
  const code = await readBlock(page, name);
  await closeDialog(page);
  return code;
}
const entry = (page: Page) => output(page, 'app/app.config.ts');

const select = (page: Page, axis: string) =>
  page.locator(`[data-create-axis="${axis}"] [role="combobox"]`);

async function revealAxis(page: Page, axis: string) {
  const toggle = page
    .locator('[data-create-section]')
    .filter({ has: page.locator(`[data-create-axis="${axis}"]`) })
    .locator(':scope > button[aria-expanded="false"]');
  if (await toggle.count()) await toggle.click();
}

async function choices(page: Page, axis: string) {
  await revealAxis(page, axis);
  const box = select(page, axis);
  const dropdown = await box.count();
  if (dropdown) {
    await box.click();
    await page.getByRole('listbox').waitFor();
  }
  const options = dropdown
    ? page.getByRole('option')
    : page.locator(`[data-create-axis="${axis}"] button[aria-pressed]`);
  const result = await options.evaluateAll((nodes) =>
    nodes.map((node) => ({
      name: node.textContent.trim(),
      selected: node.matches('[aria-pressed="true"], [aria-selected="true"]')
    }))
  );
  if (dropdown) {
    await page.keyboard.press('Escape');
    await page.getByRole('listbox').waitFor({ state: 'hidden' });
  }
  assert.equal(result.filter(({ selected }) => selected).length, 1, axis);
  return result;
}

async function choose(page: Page, axis: string, name: string) {
  await revealAxis(page, axis);
  const box = select(page, axis);
  if (!(await box.count())) return option(page, axis, name).click();
  await box.click();
  await page.getByRole('option', { name, exact: true }).click();
}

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
          style.maxWidth,
          style.paddingTop,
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

/** Changing a theme can replace the preset, and only the preset. */
const kept = async (page: Page) => {
  const url = new URL(page.url());
  for (const key of ['preset', 'view', 'mode']) url.searchParams.delete(key);
  return {
    url: url.href,
    history: await page.evaluate(() => history.length),
    cookies: (await page.context().cookies()).map(
      ({ name, value }) => `${name}=${value}`
    ),
    stores: await page.evaluate(() => [
      { ...localStorage },
      { ...sessionStorage }
    ])
  };
};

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
  const element = page.locator('[data-create-status="ready"] iframe:visible');
  await element.waitFor({ timeout: TIMEOUT });
  const frame = await (await element.elementHandle())!.contentFrame();
  assert.ok(frame, 'The preview is a frame');
  return frame;
}

/** The first switch must reveal a prepared document, just like the second. */
async function backgroundView(page: Page, view: 'app' | 'components') {
  const selector = `[data-create-status="ready"][inert] iframe[data-create-view="${view}"]`;
  const element = page.locator(selector);
  await element.waitFor({ state: 'attached', timeout: TIMEOUT });
  assert.ok(await element.isHidden());
  const frame = await (await element.elementHandle())!.contentFrame();
  assert.ok(frame);
  return frame;
}

async function setMode(page: Page, frame: Frame, mode: Mode, labels = text) {
  await button(page, labels[mode]).click();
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
  const newPage = async () => {
    const page = await context.newPage();
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      if (/hydration/i.test(message.text())) problems.push(message.text());
    });
    return page;
  };
  const tab = async (path: string) => {
    const page = await newPage();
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
    newPage,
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
async function checkLocales(browser: Browser, origin: string) {
  const titles = await Promise.all(
    LOCALES.map(async (locale) => {
      const path = locale === 'en-GB' ? '/create' : `/${locale}/create`;
      const response = await fetch(origin + path);
      assert.equal(response.status, 200, path);
      const { document } = new JSDOM(await response.text()).window;
      const texts = createMessages(locale);
      assert.equal(document.documentElement.lang, locale, path);
      assert.ok(
        document.querySelector(`header nav a[href="${path}"]`),
        `${path}: the site navigation is present before hydration`
      );
      const title = document.querySelector('h1')?.textContent.trim();
      assert.equal(title, texts.title, path);
      const groups = [
        ...document.querySelectorAll(
          '[data-create-axis] :is([role="group"], [role="combobox"])'
        )
      ];
      assert.deepEqual(
        groups.map((group) => group.getAttribute('aria-label')),
        [
          texts.base,
          texts.accent,
          texts.radius,
          texts.body,
          texts.heading,
          texts.codeFont,
          texts.code,
          texts.readingWidth,
          texts.density,
          texts.activeItem
        ],
        `${path}: a translated control for every axis`
      );
      const controls = [...document.querySelectorAll('button')].map((button) =>
        button.textContent.trim()
      );
      for (const label of [
        texts.app,
        texts.home,
        texts.showcase,
        texts.releases,
        texts.components,
        texts.wiki,
        texts.terraform,
        texts.openapi,
        texts.bruno,
        texts.typography,
        texts.layout,
        texts.getCode,
        texts.copyLink,
        texts.openPreset
      ])
        assert.ok(controls.includes(label), `${path}: ${label}`);
      return title;
    })
  );
  assert.equal(new Set(titles).size, 5, `Five languages: ${titles.join()}`);
  // The export lives in a dialog, mounted on demand in each language.
  await visiting(browser, origin, { colorScheme: 'light' }, async (visit) => {
    for (const locale of LOCALES) {
      const path = locale === 'en-GB' ? '/create' : `/${locale}/create`;
      const page = await visit.tab(path);
      const texts = createMessages(locale);
      const app = await previewOf(page);
      assert.ok(
        await app.locator(`header a[href="${path}"]`).count(),
        `${path}: linked from the app`
      );
      await button(page, texts.getCode).click();
      await page.getByRole('dialog', { name: texts.output }).waitFor();
      assert.equal(
        await readBlock(page, texts.command),
        'npm create nuxt@latest my-docs -- -t gh:kirchDev/duxt/starters/default',
        path
      );
      assert.equal(
        await readBlock(page, 'app/app.config.ts'),
        DEFAULT_ENTRY,
        path
      );
      await page.close();
    }
    assert.deepEqual(visit.problems, []);
  });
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
          heading: shown('main h1'),
          search: [...document.querySelectorAll('button')].some(
            (button) =>
              button.textContent.trim().startsWith('Search') &&
              button.checkVisibility() &&
              button.getBoundingClientRect().top >= 0
          )
        };
      }),
      {
        sidebar: true,
        contents: true,
        code: true,
        heading: true,
        search: true
      },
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
        'codeFont',
        'code',
        'readingWidth',
        'density',
        'activeItem'
      ]) {
        const options = await choices(page, axis);
        const seen = new Map<string, string>();
        let last = start;
        for (const { name, selected } of options) {
          if (name === text.custom) continue;
          if (!selected || seen.size) {
            await choose(page, axis, name);
            last = await changed(frame, last, `${mode}, ${axis}: ${name}`);
          }
          assert.equal(
            seen.get(last),
            undefined,
            `${mode}, ${axis}: ${name} has a look of its own`
          );
          seen.set(last, name);
        }
        assert.ok(
          seen.size >= (axis === 'activeItem' ? 2 : 3),
          `${axis} has presets`
        );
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
      'No storage, history entry or unrelated URL change'
    );

    const fonts = visit.requests.filter(({ type }) => type === 'font');
    for (const face of ['inter', 'geist', 'geist-mono', 'jetbrains-mono'])
      assert.ok(
        fonts.some(({ url }) =>
          new URL(url).pathname.includes(`/${face}-latin-`)
        ),
        `${face} is drawn from a local font file`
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
    for (const target of [page, frame]) {
      assert.ok(await isDark(target), `${target.url()} starts in dark mode`);
      assert.ok(
        await target
          .locator('header')
          .getByRole('button', { name: 'Switch to light theme', exact: true })
          .isVisible(),
        `${target.url()}: a dark first load offers the light theme`
      );
    }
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
    await changed(frame, start, 'red');
    assert.match(await entry(page), /accent: 'red'/);

    await option(page, 'accent', text.custom).click();
    for (const mode of MODES)
      assert.match(await field(page, mode).inputValue(), /^#[a-f0-9]{6}$/);
    const dark = await field(page, 'dark').inputValue();
    let accepted = await entry(page);
    const drawn = await look(frame);
    await enter('', '');
    const reason = (key: 'incomplete' | 'invalid', modes: string) =>
      fillMessage(text[key], { modes });
    const contrast = (modes: string) =>
      fillMessage(text.contrast, { modes }).split('{ratio}')[0]!;
    const both = fillMessage(text.and, { light: text.light, dark: text.dark });
    await refused(reason('incomplete', both), 'Nothing entered');
    await enter(OWN.light, '');
    accepted = await entry(page);
    assert.ok(
      accepted.includes(`accent: { light: '${OWN.light}', dark: '${dark}' }`),
      'A pending dark field does not block a valid light colour'
    );
    await refused(reason('incomplete', text.dark), 'One mode entered');
    await enter('indigo', dark);
    await refused(reason('invalid', text.light), 'Not a colour');
    await enter('#ffff00', dark);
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

    // A custom accent travels with the link, in both modes.
    await page.waitForURL(/preset=d[0-9A-Za-z]{3}T0blgYz4&mode=dark$/);
    const copy = await visit.tab(page.url().slice(origin.length));
    const copiedFrame = await previewOf(copy);
    assert.equal(await field(copy, 'light').inputValue(), OWN.light);
    assert.equal(await field(copy, 'dark').inputValue(), OWN.dark);
    assert.equal(await token(copiedFrame, 'primary'), OWN_DRAWN.dark);
    await copy.close();
    await page.bringToFront();

    // Copied as shown, and still there to select when the browser refuses.
    await button(page, text.getCode).click();
    await withClipboard(async () => {
      await button(
        page,
        fillMessage(text.copy, { name: 'app/app.config.ts' })
      ).click();
      await page.waitForFunction(
        async (entry) => (await navigator.clipboard.readText()) === entry,
        await readBlock(page, 'app/app.config.ts'),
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

    await closeDialog(page);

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
    assert.equal(
      await field(page, 'light').inputValue(),
      '#171717',
      'and the colour'
    );
    await page.evaluate(() => {
      for (const button of document.querySelectorAll<HTMLElement>(
        '[data-create-axis] button[aria-pressed]'
      ))
        if (button.textContent.trim() !== 'Custom') button.click();
    });
    for (const axis of ['body', 'heading', 'codeFont', 'code']) {
      const options = await choices(page, axis);
      await choose(page, axis, options.at(-1)!.name);
    }
    const last = await entry(page);
    assert.match(last, /base: 'gray',\n\s+accent: 'violet',\n\s+radius: 'lg'/);
    assert.match(last, /body: 'geist', heading: 'geist'/);
    assert.match(last, /codeFont: 'jetbrains-mono'/);
    assert.match(last, /readingWidth: 'wide'/);
    assert.match(last, /density: 'relaxed'/);
    assert.match(last, /activeItem: 'background'/);
    const jumped = await look(frame);
    await button(page, text.reset).click();
    let slowly = await changed(frame, jumped, 'Reset');
    for (const [axis, name] of [
      ['base', 'gray'],
      ['accent', 'violet'],
      ['radius', 'lg'],
      ['body', 'geist'],
      ['heading', 'geist'],
      ['codeFont', 'JetBrains Mono'],
      ['code', 'GitHub high contrast'],
      ['readingWidth', text.wide],
      ['density', text.relaxed],
      ['activeItem', text.background]
    ] as const) {
      await choose(page, axis, name);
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

    const previous = await entry(page);
    assert.deepEqual(
      await kept(page),
      before,
      'No storage or extra history entries'
    );
    await page.reload();
    await hydrated(page);
    await previewOf(page);
    assert.equal(
      await entry(page),
      previous,
      'A reload restores the shared theme'
    );

    // Navigate inside the app, but never nest another editor inside it.
    const app = await previewOf(page);
    const link = app
      .locator(`[data-duxt-sidebar] a:visible:not([href$="${FRAMED}"])`)
      .first();
    const destination = await link.getAttribute('href');
    assert.ok(destination);
    await link.click();
    await app.waitForURL(new URL(destination, origin).href);
    assert.equal(await entry(page), previous);
    const [away] = await Promise.all([
      visit.context.waitForEvent('page', { timeout: 10_000 }),
      app.locator('header').getByRole('link', { name: LABEL }).click()
    ]);
    await away.close();
    assert.equal(app.url(), new URL(destination, origin).href);
    assert.deepEqual(visit.problems, []);
  });
}

async function checkColourPickers(browser: Browser, origin: string) {
  await visiting(browser, origin, { colorScheme: 'light' }, async (visit) => {
    // The operating system's screen sampler is outside the browser.
    await visit.context.addInitScript(() => {
      if (window !== window.top) return;
      const samples = ['#15111b', undefined, '#5835b6'];
      Object.defineProperty(window, 'EyeDropper', {
        configurable: true,
        value: class {
          async open() {
            const sRGBHex = samples.shift();
            if (!sRGBHex) throw new DOMException('Cancelled', 'AbortError');
            return { sRGBHex };
          }
        }
      });
    });
    const page = await visit.tab('/create');
    const app = await previewOf(page);
    const exportColours = () =>
      button(page, text.getCode).evaluate((element) => {
        const style = getComputedStyle(element);
        return [style.backgroundColor, style.color];
      });
    const neutral = await exportColours();
    const sample = (axis: 'base' | 'accent', mode: Mode) =>
      button(page, `${text.sample} · ${text[axis]} · ${text[mode]}`);
    await option(page, 'base', text.custom).click();
    await page
      .locator('[data-create-axis=base] input[type=color]')
      .first()
      .fill('#fdf9f3');
    await sample('base', 'dark').click();
    await sample('base', 'dark').click();
    assert.equal(
      await page.locator('[name=base-dark]').inputValue(),
      '#15111b',
      'Cancelling a sample keeps the previous colour'
    );
    assert.equal(await token(app, 'background'), 'rgb(253, 249, 243)');
    assert.deepEqual(await exportColours(), neutral, 'Base stays in the demo');
    await option(page, 'accent', text.custom).click();
    await sample('accent', 'light').click();
    await page.locator('[name=accent-dark]').fill('#ba99ff');
    await page.waitForURL(/preset=d017_fnzFREbWDW2upn_&mode=light$/);
    const url = page.url();
    const code = page.locator('aside code');
    assert.equal(await code.textContent(), '--preset d017_fnzFREbWDW2upn_');
    assert.ok(
      await code.evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth &&
          el.getBoundingClientRect().height <=
            parseFloat(getComputedStyle(el).lineHeight) + 1
      ),
      'Two custom colour pairs fit on one line'
    );
    for (const axis of ['base', 'accent']) {
      const custom = option(page, axis, text.custom);
      await custom.click();
      assert.equal(await custom.getAttribute('aria-expanded'), 'false');
      assert.equal(await custom.getAttribute('aria-pressed'), 'true');
      assert.equal(
        await page
          .locator(`#create-${axis}-colours`)
          .evaluate((el) => el.clientHeight),
        0
      );
      await custom.click();
      assert.equal(await custom.getAttribute('aria-expanded'), 'true');
      assert.equal(page.url(), url, 'Folding the controls keeps the colours');
    }
    const baseLight = page.locator('[name=base-light]');
    await baseLight.fill('#5835b6');
    assert.equal(await baseLight.getAttribute('aria-invalid'), 'true');
    assert.equal(await token(app, 'background'), 'rgb(253, 249, 243)');
    assert.equal(page.url(), url, 'An unreadable colour stays out of the link');
    const baseDark = page.locator('[name=base-dark]');
    await baseDark.fill('#24191c');
    await setMode(page, app, 'dark');
    assert.equal(await token(app, 'background'), 'rgb(36, 25, 28)');
    assert.notEqual(await code.textContent(), '--preset d017_fnzFREbWDW2upn_');
    assert.equal(await baseLight.getAttribute('aria-invalid'), 'true');
    await baseDark.fill('#15111b');
    await setMode(page, app, 'light');
    await page.waitForURL(url);
    await page.reload();
    await hydrated(page);
    const restored = await previewOf(page);
    assert.equal(await baseLight.inputValue(), '#fdf9f3');
    await setMode(page, restored, 'dark');
    await backgroundView(page, 'components');
    await button(page, text.components).click();
    assert.deepEqual(
      await exportColours(),
      neutral,
      'Accent and preview mode leave the export button unchanged'
    );
    for (const frame of [restored, await previewOf(page)]) {
      assert.equal(await token(frame, 'background'), 'rgb(21, 17, 27)');
      assert.equal(await token(frame, 'primary'), 'rgb(186, 153, 255)');
    }
    const css = await output(page, 'app/assets/css/main.css');
    assert.match(css, /^:root \{[^}]*--background: #fdf9f3;/);
    assert.match(css, /\.dark \{[^}]*--background: #15111b;/);
    assert.match(await entry(page), /base: 'neutral'/);
    assert.deepEqual(visit.problems, []);
  });
}

/** A reload must show the requested view even before the editor bundle arrives. */
async function checkFirstPaint(browser: Browser, origin: string) {
  await visiting(browser, origin, { colorScheme: 'light' }, async (visit) => {
    const page = await visit.newPage();
    // Workers serve the same prerendered HTML for every shared link.
    await page.route(
      ({ pathname }) => pathname === '/create',
      async (route) => {
        const response = await route.fetch({ url: origin + '/create' });
        await route.fulfill({ response });
      }
    );
    const { promise, resolve } = Promise.withResolvers<void>();
    await page.route('**/_nuxt/**', async (route) => {
      if (route.request().resourceType() === 'script') await promise;
      await route.continue().catch(() => undefined);
    });
    try {
      await page.goto(
        origin +
          '/create?preset=d017_fnzFREbWDW2upn_&mode=dark&view=components',
        { waitUntil: 'commit' }
      );
      for (const view of ['components', 'app'] as const) {
        const node = page.locator(`iframe[data-create-view="${view}"]`);
        await node.contentFrame().locator('main h1').first().waitFor({
          state: 'attached',
          timeout: TIMEOUT
        });
        assert.equal(await node.isVisible(), view === 'components');
        const frame = await (await node.elementHandle())!.contentFrame();
        assert.ok(frame);
        assert.ok(await isDark(frame));
        assert.equal(await token(frame, 'background'), 'rgb(21, 17, 27)');
        assert.equal(await token(frame, 'primary'), 'rgb(186, 153, 255)');
      }
      for (const label of [text.components, text.dark])
        assert.equal(
          await button(page, label).getAttribute('aria-pressed'),
          'true'
        );
      assert.equal(
        await page.locator('aside code').textContent(),
        '--preset d017_fnzFREbWDW2upn_'
      );
      assert.ok(
        await page
          .locator('iframe[data-create-view=components]')
          .evaluate((frame) => {
            const { left, top, width, height } = frame.getBoundingClientRect();
            return (
              document.elementFromPoint(left + width / 2, top + height / 2) ===
              frame
            );
          }),
        'The gallery itself is in front before hydration'
      );
      // Nuxt hydrates a prerendered route at the bare path before restoring
      // its query. The editor must keep the selection the inline script drew.
      await page.evaluate(() =>
        history.replaceState(history.state, '', location.pathname)
      );
    } finally {
      resolve();
    }
    await hydrated(page);
    const gallery = await previewOf(page);
    assert.equal(
      await page.locator('aside code').textContent(),
      '--preset d017_fnzFREbWDW2upn_'
    );
    assert.equal(new URL(gallery.url()).pathname, '/create-preview');
    assert.equal(await token(gallery, 'primary'), 'rgb(186, 153, 255)');
    await backgroundView(page, 'app');
    assert.equal(
      visit.requests.filter(({ type }) => type === 'document').length,
      3,
      'Hydration keeps the two original documents'
    );
    assert.deepEqual(visit.problems, []);
  });
}

/** Hold two navigations to the same URL. Finishing the first one must not
 * let the second one overwrite a newer choice of the current view. */
async function checkRepeatedView(page: Page) {
  type Router = {
    currentRoute: { value: { query: { view?: string } } };
    beforeResolve(guard: () => Promise<void>): () => void;
    afterEach(hook: () => void): () => void;
  };
  type Root = Element & {
    __vue_app__: { config: { globalProperties: { $router: Router } } };
  };
  // The address bar already shows Components while its navigation is
  // pending. Starting from Docs would skip the first guard as a duplicate.
  await page.waitForFunction(
    () => {
      const root = document.querySelector<Root>('#__nuxt')!;
      const router = root.__vue_app__.config.globalProperties.$router;
      return router.currentRoute.value.query.view === 'components';
    },
    undefined,
    { timeout: TIMEOUT }
  );
  const view = await page
    .locator('[data-create-toggle=view]')
    .evaluate(async (group) => {
      const root = document.querySelector<Root>('#__nuxt')!;
      const router = root.__vue_app__.config.globalProperties.$router;
      const app = group.querySelector<HTMLButtonElement>(
        '[data-create-choice=app]'
      );
      const components = group.querySelector<HTMLButtonElement>(
        '[data-create-choice=components]'
      );
      const frame = () => new Promise(requestAnimationFrame);
      const hold = () => {
        const started = Promise.withResolvers<() => void>();
        const stop = router.beforeResolve(() => {
          stop();
          return new Promise<void>((resume) => started.resolve(resume));
        });
        app!.click();
        return started.promise;
      };
      const finish = async (resume: () => void) => {
        await new Promise<void>((resolve) => {
          const stop = router.afterEach(() => {
            stop();
            resolve();
          });
          resume();
        });
        await frame();
      };
      const first = await hold();
      // A reload at this point must already open Docs, even while the
      // router is waiting for its navigation guards.
      const during = new URL(location.href).searchParams.get('view');
      components!.click();
      await frame();
      const second = await hold();
      await finish(first);
      components!.click();
      await frame();
      await finish(second);
      return [
        during,
        document.querySelector<HTMLElement>('[data-create-pane]:not([inert])')
          ?.dataset.createPane,
        new URL(location.href).searchParams.get('view')
      ];
    });
  assert.deepEqual(view, [null, 'components', 'components']);
}

/** A share describes the theme and view, never private demo input or the rest of the URL. */
async function checkSharing(browser: Browser, origin: string) {
  await visiting(
    browser,
    origin,
    {
      colorScheme: 'light',
      permissions: ['clipboard-read', 'clipboard-write']
    },
    async (visit) => {
      const page = await visit.tab('/create?sample=keep#anchor');
      const app = await previewOf(page);
      const before = await untouched(page);
      assert.equal(page.url(), origin + '/create?sample=keep#anchor');
      const prepared = await backgroundView(page, 'components');
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollHeight),
        800
      );
      const preset = page.locator('aside code');
      const paste = async (value: string) => {
        await button(page, text.openPreset).click();
        await page.getByRole('dialog').getByRole('textbox').fill(value);
        await button(page, text.apply).click();
      };
      await paste('--preset dzzz');
      await page.getByRole('dialog').getByText(text.badPreset).waitFor();
      assert.equal(await preset.textContent(), '--preset d000');
      await closeDialog(page);
      await paste('--preset dT19');
      await page.waitForURL(
        origin + '/create?sample=keep&preset=d3Rb&mode=light#anchor'
      );
      assert.equal(await previewOf(page), app);
      assert.equal(
        await isDark(app),
        false,
        'A raw code preserves the preview, including legacy codes'
      );
      await paste(origin + '/create?preset=dT19');
      await page.waitForURL(
        origin +
          '/create?sample=keep&preset=d3Rb&mode=dark&view=components#anchor'
      );
      const gallery = await previewOf(page);
      assert.equal(
        gallery,
        prepared,
        'The shared link reveals the existing gallery'
      );
      assert.equal(new URL(gallery.url()).pathname, '/create-preview');
      assert.ok(await isDark(gallery));
      assert.equal(await preset.textContent(), '--preset d3Rb');
      assert.match(await entry(page), /body: 'inter', heading: 'geist'/);
      assert.deepEqual(await kept(page), before);
      await accessible(gallery);

      const title = gallery.getByRole('textbox', {
        name: text.pageTitle,
        exact: true
      });
      await title.fill('Local draft');
      await gallery.getByRole('switch', { name: text.navigation }).click();
      const shared = origin + '/create?preset=d3Rb&mode=dark&view=components';
      await withClipboard(async () => {
        const copied = (expected: string) =>
          page.waitForFunction(
            async (wanted) => (await navigator.clipboard.readText()) === wanted,
            expected,
            { timeout: TIMEOUT }
          );
        await gallery.getByRole('button', { name: text.copyMarkdown }).click();
        await copied(
          `---\ntitle: "Local draft"\ndescription: "${text.summary}"\nnavigation: false\n---\n`
        );
        await page.getByRole('button', { name: text.copyPreset }).click();
        await copied('--preset d3Rb');
        await button(page, text.copyLink).click();
        await copied(shared);
      });
      const samples = gallery.locator('[data-create-examples]');
      const filter = samples.getByRole('searchbox');
      await filter.fill('gallery');
      const cards = samples.locator('[data-create-gallery] .showcase-site');
      await cards.first().waitFor();
      assert.ok((await cards.count()) > 0);
      assert.equal(
        await samples.locator('h3').filter({ hasText: /^::/ }).count(),
        0
      );
      await filter.fill('::steps');
      assert.equal(await cards.count(), 0);
      await samples.getByRole('heading', { name: '::steps' }).waitFor();
      assert.equal(
        await samples.getByRole('heading', { name: /^::/ }).count(),
        1
      );
      await samples.getByRole('tab', { name: 'mdc', exact: true }).click();
      await samples
        .locator('pre code span[style*="create-code-"]')
        .first()
        .waitFor();
      const position = await gallery.evaluate(() => scrollY);
      assert.ok(position > 0);
      await button(page, text.app).click();
      assert.equal(await previewOf(page), app);
      assert.ok(await isDark(app));
      assert.equal(await preset.textContent(), '--preset d3Rb');
      await setMode(page, app, 'light');
      assert.equal(await preset.textContent(), '--preset d3Rb');
      await setMode(page, app, 'dark');
      await button(page, text.components).click();
      assert.equal(await previewOf(page), gallery);
      assert.equal(await title.inputValue(), 'Local draft');
      assert.equal(await gallery.evaluate(() => scrollY), position);

      // Even if a URL update is still pending, every click should have
      // revealed its own frame by the next paint, with no navigation.
      const views = [
        'app',
        'components',
        'app',
        'components',
        'app',
        'components'
      ];
      const documents = () =>
        visit.requests.filter(({ type }) => type === 'document').length;
      const loaded = documents();
      await page.waitForURL(/&view=components#anchor$/);
      await checkRepeatedView(page);
      const shown = await page
        .getByRole('group', { name: text.preview, exact: true })
        .evaluate(async (group, views) => {
          const seen = [];
          for (const view of views) {
            group
              .querySelector<HTMLButtonElement>(`[data-create-choice=${view}]`)!
              .click();
            await new Promise(requestAnimationFrame);
            const frame = document.querySelector<HTMLIFrameElement>(
              '[data-create-status=ready]:not([inert]) iframe'
            );
            seen.push(frame?.dataset.createView);
          }
          return seen;
        }, views);
      assert.deepEqual(shown, views);
      assert.equal(documents(), loaded);
      assert.equal(await preset.textContent(), '--preset d3Rb');
      assert.equal(await previewOf(page), gallery);

      const other = await visit.tab('/create?preset=broken');
      await other.getByRole('alert').getByText(text.badPreset).waitFor();
      assert.equal(await entry(other), DEFAULT_ENTRY);
      await other.close();
      await page.bringToFront();
      await button(page, text.reset).click();
      await paste(shared);
      assert.equal(await preset.textContent(), '--preset d3Rb');
      await page.reload();
      await hydrated(page);
      const restored = await previewOf(page);
      assert.equal(new URL(restored.url()).pathname, '/create-preview');
      const preparedApp = await backgroundView(page, 'app');
      await button(page, text.app).click();
      assert.equal(await previewOf(page), preparedApp);
      await button(page, text.components).click();
      assert.equal(await previewOf(page), restored);
      assert.equal(
        await restored
          .getByRole('textbox', { name: text.pageTitle, exact: true })
          .inputValue(),
        text.pageExample
      );
      // Only the toolbar and the same interactive frame fill the viewport.
      const header = page.locator('header');
      const current = header.getByRole('link', { name: LABEL, exact: true });
      assert.ok(await current.isVisible());
      await button(page, text.fullPreview).click();
      await page.waitForFunction(
        () => document.fullscreenElement === document.documentElement
      );
      await current.waitFor({ state: 'hidden' });
      await preset.waitFor({ state: 'hidden' });
      assert.equal(
        await page.locator('[data-create-choice]:visible').count(),
        9
      );
      assert.deepEqual(
        await page.locator('[data-create-preview]').boundingBox(),
        {
          x: 0,
          y: 0,
          ...page.viewportSize()
        }
      );
      assert.equal(await previewOf(page), restored);
      await button(page, text.app).click();
      assert.equal(await previewOf(page), preparedApp);
      await button(page, text.components).click();
      assert.equal(await previewOf(page), restored);
      await button(page, text.closePreview).click();
      await page.waitForFunction(() => !document.fullscreenElement);
      await current.waitFor();
      await preset.waitFor();
      await header.getByRole('button', { name: /^Search/ }).click();
      await page.getByRole('dialog').waitFor();
      await closeDialog(page);
      assert.equal(await preset.textContent(), '--preset d3Rb');
      assert.equal(await previewOf(page), restored);

      await page.setViewportSize({ width: 320, height: 740 });
      assert.ok(await header.locator('[data-duxt-header-brand]').isVisible());
      await header.locator('button[aria-expanded]:visible').first().click();
      await page
        .getByRole('dialog')
        .getByRole('link', { name: LABEL })
        .waitFor();
      await closeDialog(page);
      await button(page, text.controls).click();
      await option(page, 'accent', 'green').click();
      await closeDialog(page);
      assert.match(await entry(page), /accent: 'green'/);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        320
      );
      const snippet = restored.locator('pre.duxt-code-body');
      assert.ok(
        await snippet.evaluate((node) => node.scrollWidth > node.clientWidth)
      );
      await snippet.press('ArrowRight');
      await restored.waitForFunction(
        () => document.querySelector('pre.duxt-code-body')!.scrollLeft > 0
      );
      await accessible(restored);
      assert.deepEqual(visit.problems, []);
    }
  );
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

async function accessible(page: Page | Frame) {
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

/** A slow page must not block a return to the already visible document. */
async function checkPendingSwitch(page: Page) {
  const pending = Promise.withResolvers<void>();
  const spinner = page.locator('[data-create-loading]');
  const docs = page.locator('[data-create-pane=app]');
  const home = page.locator('[data-create-choice=home]');
  await page.route('**/de-DE', async (route) => {
    await pending.promise;
    await route.continue().catch(() => undefined);
  });
  try {
    await home.click();
    await spinner.waitFor({ timeout: TIMEOUT });
    assert.ok(await docs.isVisible());
    assert.ok(await docs.evaluate((pane) => !!pane.closest('[inert]')));
    await page.locator('[data-create-choice=app]').click();
    assert.ok(await spinner.isHidden());
    assert.ok(await docs.evaluate((pane) => !pane.closest('[inert]')));
    const start = await page.evaluate(() => performance.now());
    await home.click();
    await spinner.waitFor({ timeout: TIMEOUT });
    pending.resolve();
    await spinner.waitFor({ state: 'detached', timeout: TIMEOUT });
    assert.ok((await page.evaluate(() => performance.now())) - start >= 300);
  } finally {
    pending.resolve();
  }
}

/** The demo is a separate site. Check the real two-origin message exchange. */
async function checkPages(
  browser: Browser,
  origin: string,
  demoOrigin: string
) {
  await visiting(browser, origin, { colorScheme: 'light' }, async (visit) => {
    const path = '/de-DE/create?preset=d0050QAAlUZG&mode=dark';
    const page = await visit.tab(path);
    const docs = await previewOf(page);
    await backgroundView(page, 'components');
    const choices = page.locator('[data-create-choice]');
    assert.deepEqual(await choices.allTextContents(), [
      'Docs',
      'Startseite',
      'Showcase',
      'Releases',
      'Komponenten',
      'Wiki',
      'Terraform',
      'OpenAPI',
      'Bruno'
    ]);
    const demos = page.getByRole('group', { name: 'Demo', exact: true });
    assert.doesNotMatch(await demos.innerText(), /demo/i);
    assert.deepEqual(await demos.getByRole('button').allTextContents(), [
      'Wiki',
      'Terraform',
      'OpenAPI',
      'Bruno'
    ]);
    assert.ok(
      await choices.evaluateAll((buttons) =>
        buttons.every((button) => getComputedStyle(button).cursor === 'pointer')
      ),
      'Each page button shows the hand cursor'
    );
    for (const selector of [
      '[data-create-choice]',
      '[data-create-axis=radius] button'
    ]) {
      const buttons = page.locator(selector);
      assert.ok((await buttons.count()) > 0);
      assert.ok(
        await buttons.evaluateAll((items) =>
          items.every(
            (button) => getComputedStyle(button).userSelect === 'none'
          )
        ),
        'Rapid clicks leave the labels unselected'
      );
    }
    const loaded = () =>
      visit.requests.filter(({ type }) => type === 'document');
    assert.equal(
      loaded().filter(({ url }) => url.startsWith(demoOrigin)).length,
      0
    );
    await checkPendingSwitch(page);
    const frames: Frame[] = [];
    for (const [view, route, host] of [
      ['home', '', origin],
      ['showcase', '/showcase', origin],
      ['releases', '/releases', origin],
      ['wiki', '/wiki', demoOrigin],
      ['terraform', '/terraform', demoOrigin],
      ['openapi', '/openapi', demoOrigin],
      ['bruno', '/bruno', demoOrigin]
    ] as const) {
      await page.locator(`[data-create-choice="${view}"]`).click();
      await page
        .locator(
          `[data-create-pane="${view}"][data-create-status=ready]:not([inert])`
        )
        .waitFor();
      const frame = await previewOf(page);
      const url = new URL(frame.url());
      assert.equal(url.origin + url.pathname, host + '/de-DE' + route);
      await frame.locator('h1').first().waitFor();
      assert.equal(await token(frame, 'background'), 'rgb(149, 70, 70)', view);
      if (view === 'home') {
        // The home page embeds its own live documentation example.
        const example = frame.locator(
          '[aria-labelledby="duxt-demo"] [data-duxt-window]'
        );
        await example.scrollIntoViewIfNeeded();
        const guide = example.locator('iframe').contentFrame();
        await guide.locator('html[data-create-framed] h1').first().waitFor();
        assert.equal(
          await guide
            .locator('html')
            .evaluate((node) =>
              getComputedStyle(node).getPropertyValue('--background')
            ),
          '#954646'
        );
      }
      assert.equal(
        await page.locator('aside code').textContent(),
        '--preset d0050QAAlUZG'
      );
      await page.waitForURL(origin + path + '&view=' + view);
      frames.push(frame);
    }
    const before = loaded().length;
    await setMode(page, frames.at(-1)!, 'light', createMessages('de-DE'));
    for (const frame of [docs, ...frames])
      assert.equal(
        await token(frame, 'background'),
        'rgb(209, 0, 0)',
        frame.url()
      );

    await option(page, 'base', 'neutral').click();
    const neutral = await token(docs, 'background');
    assert.notEqual(neutral, 'rgb(209, 0, 0)');
    await demos.getByRole('button', { name: 'Wiki' }).click();
    const wiki = await previewOf(page);
    assert.equal(wiki, frames[3]);
    assert.equal(await token(wiki, 'background'), neutral);
    assert.equal(
      loaded().length,
      before,
      'Revisiting a page and editing the theme preserve the documents'
    );
    await page.waitForURL(
      origin + '/de-DE/create?preset=d000&mode=light&view=wiki'
    );
    // Simulate a static host by requesting the bare page and restoring
    // the shared address before its first script. Keep the real HTTP
    // response so the browser can still load the second local server.
    const shared = page.url();
    await page.addInitScript((url) => {
      if (window === window.top && location.pathname === '/de-DE/create')
        history.replaceState(history.state, '', url);
    }, shared);
    const slow = Promise.withResolvers<void>();
    await page.route('**/_nuxt/**', async (route) => {
      if (
        route.request().resourceType() === 'script' &&
        route.request().frame() === page.mainFrame()
      )
        await slow.promise;
      await route.continue().catch(() => undefined);
    });
    try {
      await page.goto(origin + '/de-DE/create', { waitUntil: 'commit' });
      await page
        .frameLocator('iframe[data-create-view=wiki]')
        .locator('main h1')
        .first()
        .waitFor({ timeout: TIMEOUT });
      assert.equal(
        await page
          .locator('[data-create-choice][aria-pressed=true]')
          .textContent(),
        'Wiki'
      );
    } finally {
      slow.resolve();
    }
    await hydrated(page);
    assert.equal(
      new URL((await previewOf(page)).url()).pathname,
      '/de-DE/wiki'
    );
    assert.deepEqual(visit.problems, []);
  });
}

/** duxt.app's `/create` (#606): the theme controls around a framed page. */
export async function checkCreatePage(
  browser: Browser,
  origin: string,
  demoOrigin: string
) {
  await checkAxes(browser, origin);
  await checkSelection(browser, origin);
  await checkColourPickers(browser, origin);
  await checkFirstPaint(browser, origin);
  await checkSharing(browser, origin);
  await checkPages(browser, origin, demoOrigin);
  await checkFailure(browser, origin);
  await checkLocales(browser, origin);
  console.log(
    'Create page: 7 locales, both modes, nine pages across both sites, interactive examples, mobile controls, share and restore, export, retry and isolated storage.'
  );
}
