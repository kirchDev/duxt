import assert from 'node:assert/strict';
import { hydrated, type Page } from './browser.ts';

const docs = '/de-DE/docs';
const destinations = [
  { path: '/de-DE/openapi', landmark: 'Endpunkte', hasPicker: true },
  { path: '/de-DE/wiki', landmark: 'Dokumentation', hasPicker: false },
  { path: '/de-DE/changelog', landmark: 'Versionen', hasPicker: false }
];

export async function assertDemoSidebarAlignment(
  page: Page,
  origin: string,
  containerWidth: 'none' | '90rem'
) {
  const response = await page.goto(origin + docs);
  assert.equal(response?.status(), 200, docs);
  await hydrated(page);
  await page.addStyleTag({
    content: `:root { --duxt-container-width: ${containerWidth}; }`
  });

  const viewportWidth = page.viewportSize()?.width;

  async function measure(path: string, landmark: string, hasPicker: boolean) {
    await page
      .locator('[data-duxt-sidebar-column]')
      .getByRole('navigation', { name: landmark, exact: true })
      .waitFor({ timeout: 15_000 });
    await page.evaluate(() => document.fonts.ready);
    const geometry = await page.evaluate(() => {
      const column = document.querySelector('[data-duxt-sidebar-column]');
      const head = column?.querySelector('[data-duxt-sidebar-head]');
      const header = document.querySelector('header');
      const search = head?.querySelector('button:has(kbd)');
      const version = head?.querySelector('[data-duxt-sidebar-version]');
      const tree = head?.nextElementSibling;
      const locale = header?.querySelector(
        'button[aria-label="Sprache wechseln"]'
      );
      const theme = header?.querySelector(
        'button[aria-label="Zum hellen Erscheinungsbild wechseln"], button[aria-label="Zum dunklen Erscheinungsbild wechseln"]'
      );
      function bounds(element: Element | null | undefined) {
        if (!element?.checkVisibility({ visibilityProperty: true }))
          return null;
        const { x, y, width, height } = element.getBoundingClientRect();
        return [x, y, width, height].map(Math.round);
      }
      return {
        container: getComputedStyle(document.documentElement)
          .getPropertyValue('--duxt-container-width')
          .trim(),
        sidebar: bounds(column)?.slice(0, 3),
        search: bounds(search),
        version: bounds(version),
        treeStart:
          tree &&
          Math.round(
            tree.getBoundingClientRect().top +
              parseFloat(getComputedStyle(tree).paddingTop) +
              parseFloat(getComputedStyle(tree).borderTopWidth)
          ),
        locale: bounds(locale),
        theme: bounds(theme),
        visibleSearches: [
          ...(head?.querySelectorAll('button:has(kbd)') ?? []),
          ...(header?.querySelectorAll('button:has(kbd)') ?? [])
        ].filter((button) => button.checkVisibility()).length,
        picker: !!version?.querySelector('[data-duxt-version-trigger]'),
        focusableInSlot: !!version?.querySelector(
          'a[href], button, input, select, [tabindex]'
        )
      };
    });
    const { container, picker, focusableInSlot, visibleSearches, ...boxes } =
      geometry;
    assert.equal(container, containerWidth, path);
    assert.ok(
      boxes.sidebar &&
        boxes.search &&
        boxes.treeStart &&
        boxes.locale &&
        boxes.theme,
      `${path}: visible sidebar, search, tree and header controls`
    );
    assert.equal(visibleSearches, 1, `${path}: one desktop search`);
    assert.equal(
      picker,
      hasPicker,
      `${path}: picker only where versions can be switched`
    );
    assert.equal(
      focusableInSlot,
      hasPicker,
      `${path}: reserved version space is inert`
    );
    if (path === '/de-DE/wiki' || path === '/de-DE/changelog') {
      assert.equal(
        await page.locator('[data-duxt-outline-trigger]').isVisible(),
        path === '/de-DE/wiki' && viewportWidth === 1152,
        `${path}: outline is available where the desktop page needs it`
      );
    }
    return boxes;
  }

  const baseline = await measure(docs, 'Dokumentation', true);
  assert.ok(baseline.version, 'Docs has a visible version slot');
  const menu = page
    .locator('header')
    .first()
    .getByRole('button', { name: 'Menu', exact: true });
  const failures: string[] = [];
  for (const { path, landmark, hasPicker } of destinations) {
    await menu.click();
    await page
      .getByRole('menuitem')
      .and(page.locator(`[href="${path}"]`))
      .click();
    await page.waitForURL(origin + path);
    const actual = await measure(path, landmark, hasPicker);
    for (const key of Object.keys(baseline) as (keyof typeof baseline)[]) {
      if (JSON.stringify(actual[key]) !== JSON.stringify(baseline[key])) {
        failures.push(
          `${path} ${key}: expected ${JSON.stringify(baseline[key])}, got ${JSON.stringify(actual[key])}`
        );
      }
    }
  }
  assert.deepEqual(
    failures,
    [],
    `Desktop sidebar alignment (${viewportWidth}px, ${containerWidth})\n${failures.join('\n')}`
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
    assert.deepEqual(others, [], 'Wiki foundations settles without a jump');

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
