import assert from 'node:assert/strict';
import {
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import {
  browserPath,
  hydrated,
  launchBrowser,
  missingBrowser
} from '../../../apps/www/scripts/browser.ts';

/**
 * Does a split export draw the icons its client bundle does not hold?
 *
 * The page puts the names together at runtime, so the scan for the bundle
 * misses them. One icon is in the page from the start and has to be in its
 * HTML, although the Iconify API is a dead address while the site is built. Two
 * more appear on a click, where a static host has no icon route to answer.
 */
const API = 'https://icons.invalid';
const PATH = '/runtime-icons';
const PAGE = `<script setup lang="ts">
const open = ref(false);
const icon = (...parts: string[]) => parts.join(':');
</script>
<template>
  <div>
    <h1>Runtime icons</h1>
    <span data-icon="rendered"><Icon :name="icon('lucide', 'anchor')" /></span>
    <button data-open type="button" @click="open = true">Show icons</button>
    <template v-if="open">
      <span data-icon="lucide"><Icon :name="icon('lucide', 'axe')" /></span>
      <span data-icon="custom"><Icon :name="icon('fixture', 'mark')" /></span>
    </template>
  </div>
</template>
`;

/** Add the page and its collection to `site`; returns the options they need. */
export function writeIconPage(site: string): string {
  mkdirSync(join(site, 'app/fixture-icons'));
  writeFileSync(
    join(site, 'app/fixture-icons/mark.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 4h16v16H4z"/></svg>\n'
  );
  writeFileSync(join(site, `app/pages${PATH}.vue`), PAGE);
  return `, icon: { iconifyApiEndpoint: '${API}', customCollections: [{ prefix: 'fixture', dir: './app/fixture-icons' }] }`;
}

export function removeIconPage(site: string) {
  rmSync(join(site, 'app/fixture-icons'), { recursive: true, force: true });
  rmSync(join(site, `app/pages${PATH}.vue`), { force: true });
}

/** Read the page of the export in `dir`, as a static host serves it. */
export async function checkIcons(check: string, dir: string, origin: string) {
  const html = readFileSync(join(dir, PATH, 'index.html'), 'utf8');
  assert.ok(
    JSDOM.fragment(html).querySelector('[data-icon="rendered"] svg > *'),
    `${check}: ${PATH} was written with an empty icon.`
  );

  const executable = browserPath();
  assert.ok(executable, missingBrowser(check));
  const browser = await launchBrowser(executable);
  try {
    const page = await browser.newPage();
    const asked: string[] = [];
    await page.route('**/*', async (route) => {
      const { origin: host, pathname, search } = new URL(route.request().url());
      if (host === API) {
        asked.push(`${API}${pathname}${search}`);
        return route.fulfill({
          headers: { 'access-control-allow-origin': '*' },
          json: {
            prefix: 'lucide',
            icons: { axe: { body: '<path d="M4 4h16"/>' } },
            width: 24,
            height: 24
          }
        });
      }
      if (host !== origin) return route.abort();
      if (pathname.startsWith('/api/_nuxt_icon/')) asked.push(pathname);
      const file = [pathname, `${pathname}/index.html`]
        .map((path) => join(dir, path))
        .find((path) => statSync(path, { throwIfNoEntry: false })?.isFile());
      await route.fulfill(file ? { path: file } : { status: 404 });
    });
    await page.goto(`${origin}${PATH}`);
    await hydrated(page);
    await page.locator('[data-open]').click();
    const drawn = await Promise.all(
      ['rendered', 'custom', 'lucide'].map((icon) =>
        page
          .locator(`[data-icon="${icon}"] svg > *`)
          .first()
          .waitFor({ state: 'attached', timeout: 10_000 })
          .then(
            () => `${icon}: drawn`,
            () => `${icon}: empty`
          )
      )
    );
    // The one request also proves that the bundle does not hold the icon.
    assert.deepEqual(
      { drawn, asked },
      {
        drawn: ['rendered: drawn', 'custom: drawn', 'lucide: drawn'],
        asked: [`${API}/lucide.json?icons=axe`]
      },
      `${check}: the icons of ${PATH} in the browser, and where it asked for them.`
    );
  } finally {
    await browser.close();
  }
}
