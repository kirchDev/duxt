import assert from 'node:assert/strict';
import { hydrated, type Page } from './browser.ts';

const SETTLE_TIMEOUT = 15_000;
/** The head's bottom padding, all a compact head leaves below search. */
const COMPACT_GAP = 12;
/** The version row and the gap above it. */
const VERSION_ROW = 32 + 8;

interface Section {
  path: string;
  /** The name of the sidebar's landmark. */
  landmark: string;
  /** Where its version picker leads for v2.x. Without one the head is compact. */
  older?: string;
}

const docs: Section = {
  path: '/de-DE/docs',
  landmark: 'Dokumentation',
  older: '/de-DE/docs/v2.x'
};
const wiki: Section = { path: '/de-DE/wiki', landmark: 'Dokumentation' };
const changelog: Section = { path: '/de-DE/changelog', landmark: 'Versionen' };
const openapi: Section = {
  path: '/de-DE/openapi',
  landmark: 'Endpunkte',
  older: '/de-DE/v2.x/openapi'
};

/** The sidebar head of one painted frame. */
interface SectionHead {
  layout: string;
  sidebar: number[] | null;
  search: number[] | null;
  searches: number;
  version: number[] | null;
  /** What the head draws below search. */
  rows: number;
  /** From search to the divider above the tree. */
  gap: number;
}

/**
 * Records every sidebar head the page paints, from the server's markup through
 * hydration and client navigation. Its columns are sticky, so only frames at
 * the top of the page compare.
 */
function recordSectionHead(containerWidth: string) {
  const seen = new Set<string>();
  (window as unknown as { sectionHead: Set<string> }).sectionHead = seen;

  const bounds = (element: Element | null | undefined) => {
    if (!element?.checkVisibility({ visibilityProperty: true })) return null;
    const { x, y, width, height } = element.getBoundingClientRect();
    return [x, y, width, height].map(Math.round);
  };

  const sample = () => {
    requestAnimationFrame(sample);
    document.documentElement.style.setProperty(
      '--duxt-container-width',
      containerWidth
    );
    const column = document.querySelector('[data-duxt-sidebar-column]');
    const tree = column?.querySelector('[data-duxt-sidebar-tree]');
    if (!column || !tree || window.scrollY) return;
    const search = column.querySelector('button:has(kbd)');
    const rows = [
      ...(column.querySelector('[data-duxt-sidebar-head]')?.children ?? [])
    ];
    const state: SectionHead = {
      layout:
        (column.matches('[data-wiki-sidebar]') ? 'wiki: ' : '') +
        column.querySelector('nav')?.getAttribute('aria-label'),
      sidebar: bounds(column)?.slice(0, 3) ?? null,
      search: bounds(search),
      searches: [
        ...document.querySelectorAll(
          ':is(header, [data-duxt-sidebar-column]) button:has(kbd)'
        )
      ].filter((button) => button.checkVisibility()).length,
      version: bounds(column.querySelector('[data-duxt-version-trigger]')),
      rows: rows.length - 1 - rows.findIndex((row) => row.contains(search)),
      gap: Math.round(
        tree.getBoundingClientRect().top -
          (search?.getBoundingClientRect().bottom ?? 0)
      )
    };
    seen.add(JSON.stringify(state));
  };
  requestAnimationFrame(sample);
}

/** Two readings in a row agree, and nothing in the header is still sliding. */
async function settled(page: Page, { path, landmark }: Section) {
  // The Wiki and Docs share a landmark name, and the URL changes first.
  const own =
    path === wiki.path ? '[data-wiki-sidebar]' : ':not([data-wiki-sidebar])';
  await page
    .locator(`[data-duxt-sidebar-column]${own}`)
    .getByRole('navigation', { name: landmark, exact: true })
    .waitFor({ timeout: SETTLE_TIMEOUT });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForFunction(
    () => {
      const parts = [
        ...document.querySelectorAll('header, [data-duxt-sidebar-head]')
      ];
      const layout = JSON.stringify(
        parts.flatMap((part) =>
          [part, ...part.querySelectorAll('a, button')].map((element) => {
            const { x, y, width, height } = element.getBoundingClientRect();
            return [x, y, width, height];
          })
        )
      );
      const seen = window as { duxtLayout?: string };
      const last = seen.duxtLayout;
      seen.duxtLayout = layout;
      return (
        layout === last &&
        !parts.some((part) =>
          part
            .getAnimations({ subtree: true })
            .some((animation) => animation instanceof CSSTransition)
        )
      );
    },
    undefined,
    { timeout: SETTLE_TIMEOUT }
  );
}

/** The picker of the sidebar takes the reader to another version. */
async function pick(page: Page, version: string, url: string) {
  await page
    .locator('[data-duxt-sidebar-column] [data-duxt-version-trigger]')
    .click();
  await page
    .getByRole('menuitem')
    .filter({ has: page.getByText(version, { exact: true }) })
    .click();
  await page.waitForURL(url, { timeout: 10_000 });
}

/**
 * Search and the sidebar stay where they are from one section to the next. The
 * version row is there only where versions can be switched, and every section
 * paints one head: opened directly, reached from the menu and returned to.
 */
export async function assertDemoSidebarAlignment(
  parent: Page,
  origin: string,
  containerWidth: 'none' | '90rem'
) {
  const viewport = parent.viewportSize();
  // A context of its own: the notice closed below stays open for other checks.
  const context = await parent.context().browser()!.newContext({ viewport });
  const failures: string[] = [];

  try {
    const page = await context.newPage();
    // The notice appears only in the browser and pushes the page down. Closed,
    // the server's markup and the hydrated page share one position.
    await page.addInitScript(() =>
      localStorage.setItem('duxt:announcements', '["demo-notice"]')
    );
    await page.addInitScript(recordSectionHead, containerWidth);

    /** The heads painted since the last call, once the section has settled. */
    async function painted(section: Section) {
      const { path } = section;
      await settled(page, section);
      if (path === wiki.path || path === changelog.path)
        assert.equal(
          await page.locator('[data-duxt-outline-trigger]').isVisible(),
          path === wiki.path && viewport?.width === 1152,
          `${path}: outline is available where the desktop page needs it`
        );
      return page.evaluate(() => {
        const { sectionHead } = window as unknown as {
          sectionHead: Set<string>;
        };
        const heads = [...sectionHead];
        sectionHead.clear();
        return heads;
      });
    }

    /** The header's own controls, which no section may move. */
    function controls() {
      return page.evaluate(() =>
        [
          'button[aria-label="Sprache wechseln"]',
          'button[aria-label="Zum hellen Erscheinungsbild wechseln"], button[aria-label="Zum dunklen Erscheinungsbild wechseln"]'
        ].map((selector) => {
          const button = document.querySelector(`header :is(${selector})`);
          if (!button?.checkVisibility({ visibilityProperty: true }))
            return null;
          const { x, y, width, height } = button.getBoundingClientRect();
          return [x, y, width, height].map(Math.round);
        })
      );
    }

    const heads = new Map<Section, string>();
    let first: { head: SectionHead; controls: (number[] | null)[] } | undefined;
    for (const section of [docs, wiki, changelog, openapi]) {
      const { path, older } = section;
      const response = await page.goto(origin + path);
      assert.equal(response?.status(), 200, path);
      await hydrated(page);
      const [seen, ...others] = await painted(section);
      assert.ok(seen, `${path} draws a sidebar`);
      if (others.length)
        failures.push(`${path} jumps: ${[seen, ...others].join(' then ')}`);
      const settledHead = others.at(-1) ?? seen;
      heads.set(section, settledHead);

      const head = JSON.parse(settledHead) as SectionHead;
      const buttons = await controls();
      assert.ok(
        head.sidebar && head.search && buttons.every(Boolean),
        `${path}: visible sidebar, search and header controls`
      );
      first ??= { head, controls: buttons };
      const expected = {
        ...first.head,
        layout: head.layout,
        version: older ? first.head.version : null,
        rows: older ? 1 : 0,
        gap: older ? COMPACT_GAP + VERSION_ROW : COMPACT_GAP,
        searches: 1,
        controls: first.controls
      };
      const actual = { ...head, controls: buttons };
      for (const key of Object.keys(expected) as (keyof typeof expected)[])
        if (JSON.stringify(actual[key]) !== JSON.stringify(expected[key]))
          failures.push(
            `${path} ${key}: expected ${JSON.stringify(expected[key])}, got ${JSON.stringify(actual[key])}`
          );

      if (!older) continue;
      assert.ok(head.version, `${path} has a version picker`);
      await pick(page, 'v2.x', origin + older);
    }

    await page.goto(origin + docs.path);
    await hydrated(page);
    await painted(docs);
    const menu = page
      .locator('header')
      .first()
      .getByRole('button', { name: 'Menu', exact: true });
    let from = docs;
    for (const to of [wiki, changelog, docs, openapi]) {
      await menu.click();
      await page
        .getByRole('menuitem')
        .and(page.locator(`[href="${to.path}"]`))
        .click();
      await page.waitForURL(origin + to.path);
      const seen = await painted(to);
      const [before, after] = [heads.get(from), heads.get(to)];
      if (
        seen.at(-1) !== after ||
        seen.some((head) => head !== before && head !== after)
      )
        failures.push(
          `${from.path} to ${to.path}: expected ${before} then ${after}, got ${seen.join(' then ')}`
        );
      from = to;
    }
  } finally {
    await context.close();
  }

  assert.deepEqual(
    failures,
    [],
    `Desktop sidebar alignment (${viewport?.width}px, ${containerWidth})\n${failures.join('\n')}`
  );
}

/** The sidebar controls and the first group, as a reader sees them. */
interface DocsHead {
  sidebarSearches: number;
  headerSearches: number;
  version: string | null;
  groupTop: number | null;
}

/**
 * Records every state of the controls the page paints, from the server's
 * markup through hydration and client navigation. A frame counts only while
 * neither the page nor the tree is scrolled, so the positions compare.
 */
function recordDocsHead(containerWidth: string) {
  const seen = new Set<string>();
  (window as unknown as { docsHead: Set<string> }).docsHead = seen;

  const count = (selector: string) =>
    [...document.querySelectorAll(selector)].filter((element) =>
      element.checkVisibility({ visibilityProperty: true })
    ).length;

  const sample = () => {
    requestAnimationFrame(sample);
    document.documentElement.style.setProperty(
      '--duxt-container-width',
      containerWidth
    );
    const group = document.querySelector(
      '[data-duxt-sidebar-column] [data-duxt-sidebar-group]'
    );
    const tree = document.querySelector(
      '[data-duxt-sidebar-column] [data-duxt-sidebar-tree]'
    );
    if (!group || !tree || window.scrollY || tree.scrollTop) return;
    const version = document.querySelector(
      '[data-duxt-sidebar-column] [data-duxt-version-trigger]'
    );
    const state: DocsHead = {
      sidebarSearches: count('[data-duxt-sidebar-column] button:has(kbd)'),
      headerSearches: count('header button:has(kbd)'),
      version: version?.checkVisibility({ visibilityProperty: true })
        ? (version
            .querySelector('[data-duxt-version-label]')
            ?.textContent?.trim() ?? '')
        : null,
      groupTop: Math.round(group.getBoundingClientRect().top)
    };
    seen.add(JSON.stringify(state));
  };
  requestAnimationFrame(sample);
}

/** Docs pages a header menu links on their own, beside the group they are in. */
const linkedPages = ['images', 'diagrams', 'source', 'versions'];

/** Sidebar links to follow from Wiki foundations, crossing those pages. */
const walk = [
  'comparison',
  'images',
  'wiki-foundations',
  'source',
  'infobox-scope'
];

/**
 * Every page of a versioned Docs area keeps search and the version picker in
 * the sidebar, and its first group in place: opened directly, followed from the
 * tree and returned to with Back.
 */
export async function assertDemoDocsHead(
  parent: Page,
  origin: string,
  containerWidth: 'none' | '90rem'
) {
  const viewport = parent.viewportSize();
  // A context of its own: the notice closed below stays open for other checks.
  const context = await parent.context().browser()!.newContext({ viewport });
  const failures: string[] = [];

  try {
    const page = await context.newPage();
    // The notice appears only in the browser and pushes the page down. Closed,
    // the server's markup and the hydrated page share one position.
    await page.addInitScript(() =>
      localStorage.setItem('duxt:announcements', '["demo-notice"]')
    );
    await page.addInitScript(recordDocsHead, containerWidth);

    /** The states painted since the last call, once the page has settled. */
    async function states() {
      await page.evaluate(async () => {
        await document.fonts.ready;
        for (let frame = 0; frame < 3; frame++)
          await new Promise((done) => requestAnimationFrame(done));
      });
      return page.evaluate(() => {
        const { docsHead } = window as unknown as { docsHead: Set<string> };
        const painted = [...docsHead];
        docsHead.clear();
        return painted;
      });
    }

    async function open(path: string) {
      const response = await page.goto(origin + path);
      assert.equal(response?.status(), 200, path);
      await hydrated(page);
      return states();
    }

    /** The picker takes the reader to the same page in another version. */
    async function assertPicker(version: string, path: string) {
      const trigger = page.locator(
        '[data-duxt-sidebar-column] [data-duxt-version-trigger]'
      );
      // A missing picker is already a failure of `compare`.
      if (!(await trigger.isVisible())) return;
      await trigger.click();
      await page
        .getByRole('menuitem')
        .filter({ has: page.getByText(version, { exact: true }) })
        .click();
      await page
        .waitForURL(origin + path, { timeout: 10_000 })
        .catch(() =>
          failures.push(`picking ${version}: ${page.url()} instead of ${path}`)
        );
    }

    const [first, ...others] = await open('/docs/wiki-foundations');
    assert.ok(first, 'Wiki foundations draws a Docs group');
    assert.equal(
      await page.locator('[data-duxt-announcement]').count(),
      0,
      'The demo notice is closed'
    );
    const { groupTop } = JSON.parse(first) as DocsHead;
    assert.deepEqual(
      others,
      [],
      `Wiki foundations settles without a jump from ${first}`
    );

    function compare(step: string, version: string, painted: string[]) {
      const expected = JSON.stringify({
        sidebarSearches: 1,
        headerSearches: 0,
        version,
        groupTop
      } satisfies DocsHead);
      if (painted.length !== 1 || painted[0] !== expected)
        failures.push(
          `${step}: expected ${expected}, got ${painted.join(' then ') || 'no sidebar'}`
        );
    }
    compare('/docs/wiki-foundations', 'v3.x', [first]);

    for (const name of linkedPages) {
      const current = `/docs/${name}`;
      const older = `/docs/v2.x/${name}`;
      compare(current, 'v3.x', await open(current));
      await assertPicker('v2.x', older);
      compare(older, 'v2.x', await open(older));
      await assertPicker('v3.x', current);
    }

    await open('/docs/wiki-foundations');
    const visited = ['/docs/wiki-foundations'];
    for (const name of walk) {
      const path = `/docs/${name}`;
      await page
        .locator(`[data-duxt-sidebar-column] a[href="${path}"]`)
        .click();
      await page.waitForURL(origin + path);
      await page
        .locator(
          `[data-duxt-sidebar-column] a[href="${path}"][aria-current="page"]`
        )
        .waitFor();
      compare(`link to ${path}`, 'v3.x', await states());
      visited.push(path);
    }
    visited.pop();
    for (const path of visited.reverse()) {
      await page.goBack();
      await page.waitForURL(origin + path);
      await page
        .locator(
          `[data-duxt-sidebar-column] a[href="${path}"][aria-current="page"]`
        )
        .waitFor();
      compare(`Back to ${path}`, 'v3.x', await states());
    }
  } finally {
    await context.close();
  }

  assert.deepEqual(
    failures,
    [],
    `Docs sidebar controls (${viewport?.width}px, ${containerWidth})\n${failures.join('\n')}`
  );
}
