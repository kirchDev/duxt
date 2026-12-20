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
