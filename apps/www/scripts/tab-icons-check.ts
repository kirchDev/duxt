import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright-core';
import { hydrated } from './browser.ts';

/**
 * Each tab, and the icon it must draw; `null` is a tab without one.
 * `simple-icons:gitea` and `simple-icons:forgejo` are named in the fixture's
 * Markdown and nowhere else, so they show that an author's icon reaches a
 * production build.
 */
const TABS: readonly [label: string, icon: string | null][] = [
  ['nuxt.config.ts', 'vscode-icons:file-type-nuxt'],
  ['Homebrew', 'vscode-icons:file-type-brew'],
  ['cargo install', 'vscode-icons:file-type-cargo'],
  ['GitHub Actions', 'simple-icons:githubactions'],
  ['pnpm', 'vscode-icons:file-type-light-pnpm'],
  ['npm', 'simple-icons:gitea'],
  ['Something else', 'lucide:terminal'],
  ['macOS', 'simple-icons:apple'],
  ['Windows', 'simple-icons:forgejo'],
  ['Linux', 'simple-icons:linux'],
  ['Neither', null]
];

/** The first path of every expected icon, as the site's own icon API has it. */
async function iconPaths(origin: string): Promise<Map<string, string>> {
  const paths = new Map<string, string>();
  for (const [, icon] of TABS) {
    if (!icon) continue;
    const [collection, name] = icon.split(':') as [string, string];
    const response = await fetch(
      `${origin}/api/_nuxt_icon/${collection}.json?icons=${name}`
    );
    const data = (await response.json()) as {
      icons: Record<string, { body: string }>;
    };
    const path = /\sd="([^"]+)"/.exec(data.icons[name]?.body ?? '')?.[1];
    assert.ok(path, `${icon} exists`);
    paths.set(icon, path);
  }
  return paths;
}

async function assertIcons(
  page: Page,
  paths: Map<string, string>,
  when: string
) {
  for (const [label, icon] of TABS) {
    const visible = page
      .getByRole('tab', { name: label, exact: true })
      .locator('svg:visible');
    assert.equal(
      await visible.count(),
      icon ? 1 : 0,
      `${when}: "${label}" shows ${icon ? 'one icon' : 'no icon'}`
    );
    if (icon)
      assert.ok(
        (await visible.innerHTML()).includes(paths.get(icon)!),
        `${when}: "${label}" shows ${icon}`
      );
  }
}

/** Icons on the tabs of `::code-group` and `::tab-group` (#267). */
export async function checkTabIcons(browser: Browser, origin: string) {
  const paths = await iconPaths(origin);
  const url = `${origin}/page-types/tab-icons`;

  const still = await browser.newContext({
    javaScriptEnabled: false,
    colorScheme: 'light'
  });
  const served = await still.newPage();
  await served.goto(url);
  await assertIcons(served, paths, 'Without JavaScript');
  await still.close();

  const context = await browser.newContext({ colorScheme: 'light' });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) errors.push(message.text());
  });
  await page.goto(url);
  await hydrated(page);
  await assertIcons(page, paths, 'Hydrated');
  assert.deepEqual(errors, [], 'Tab icons hydrate cleanly');

  // The info line around `icon=` keeps its other parts.
  await page.getByRole('tab', { name: 'npm', exact: true }).click();
  const npm = page.locator('[data-duxt-tab-panel="npm"]');
  assert.equal(await npm.locator('pre.duxt-line-numbers').count(), 1);
  assert.equal(await npm.locator('.line.highlight').count(), 1);

  await page.setViewportSize({ width: 320, height: 800 });
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= 320, `The tabs fit a phone: ${width}px`);
  const last = await page
    .getByRole('tab', { name: 'Neither', exact: true })
    .boundingBox();
  assert.ok(
    last && last.x + last.width <= 320,
    `Every tab of a tab group is on screen: ${JSON.stringify(last)}`
  );

  // Reached inside the app, nothing was rendered by the server: an icon comes
  // from the client bundle or the site itself, never from Iconify.
  const external: string[] = [];
  await context.route(/iconify/, (route) => {
    external.push(route.request().url());
    return route.abort();
  });
  await page.goto(`${origin}/page-types/docs`);
  await hydrated(page);
  await page.evaluate(async () => {
    const root = document.querySelector('#__nuxt') as Element & {
      __vue_app__: {
        config: {
          globalProperties: { $router: { push(to: string): Promise<void> } };
        };
      };
    };
    await root.__vue_app__.config.globalProperties.$router.push(
      '/page-types/tab-icons'
    );
  });
  await page
    .getByRole('tab', { name: 'Windows', exact: true })
    .locator('svg path')
    .waitFor();
  await assertIcons(page, paths, 'After navigation');
  assert.deepEqual(external, [], 'No icon is fetched from Iconify');
  await context.close();

  const markdown = await (await fetch(`${url}.md`)).text();
  assert.match(markdown, /```sh \[Homebrew\]\nbrew install acme\n```/);
  assert.match(markdown, /\[npm\] icon=simple-icons:gitea/);
}
