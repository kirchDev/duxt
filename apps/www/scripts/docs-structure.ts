/**
 * #223 on the BUILT site: the documentation as Content and Nitro serve it,
 * in every language, read from the `/checkout` edition — the working tree,
 * which the node build adds beside the downloaded ones (`site-sources.ts`).
 *
 * Four claims, each able to fail for the reason it names:
 *
 * - every former index URL answers with a 301 to its folder's FIRST page, the
 *   exact URL computed here from the files (numbered order, into the first
 *   subfolder), not taken from the `redirectFrom` that is supposed to say it —
 *   or serves, where the folder became one page at the same URL;
 * - every other page path the documentation had before still serves, or
 *   answers with a 301 to the page whose `redirectFrom` claims it;
 * - the sidebar draws each section's folder as a group titled like its own
 *   `.navigation.yml`, no entry repeats the heading it sits under, and no entry
 *   links to a former index URL;
 * - a page written in English only answers in every other language, with the
 *   notice that says so (#719). Its `noindex` is `check:seo`'s to prove: this
 *   whole edition carries one.
 *
 * The decision log is the one folder with an index page: it is a page at the
 * folder's URL, and `decision-log.ts` checks how it is shown (#265).
 *
 * The file-level twin is `tests/docs-structure.test.ts`; this one proves what
 * the files become.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Page } from 'playwright-core';
import { hydrated } from './browser.ts';
import docsPathsBefore from '../tests/fixtures/docs-paths.json' with { type: 'json' };

const docs = join(import.meta.dirname, '..', '..', '..', 'docs');
const EDITION = '/checkout';
/** Tree folder → the locale segment a reader's URL carries. */
const TREES = {
  '': '',
  de: '/de-DE',
  es: '/es-ES',
  fr: '/fr-FR',
  pt: '/pt-PT'
};

/** Contributor pages and decisions are not translated (ADR-0020). */
const ENGLISH_ONLY = ['/contributing/development', '/adr'];
/** The layer's own words for the notice above an untranslated page. */
const untranslatedNotice = (tree: string) =>
  (
    JSON.parse(
      readFileSync(
        join(docs, `../packages/duxt/i18n/locales/${tree}/duxt/page.json`),
        'utf8'
      )
    ) as { duxt: { page: { untranslated: { title: string } } } }
  ).duxt.page.untranslated.title;

const order = (name: string) => Number(/^(\d+)\./.exec(name)?.[1] ?? Infinity);
const segment = (name: string) =>
  name.replace(/^\d+\./, '').replace(/\.md$/, '');

/** The URL of a page or folder inside `url`; an index page has its folder's. */
const urlIn = (url: string, name: string) =>
  name === 'index.md' ? url || '/' : `${url}/${segment(name)}`;

/** The entries Content lists for a folder, in its order. */
function entries(directory: string) {
  return readdirSync(directory, { withFileTypes: true })
    .filter(
      (entry) =>
        !entry.name.startsWith('_') &&
        !entry.name.startsWith('.') &&
        (entry.isDirectory() || entry.name.endsWith('.md'))
    )
    .sort(
      (a, b) => order(a.name) - order(b.name) || a.name.localeCompare(b.name)
    );
}

/** The URL of a folder's first page, descending into a first subfolder. */
function firstPage(directory: string, url: string): string {
  const first = entries(directory)[0];
  assert.ok(first, `${directory} has a page`);
  const next = `${url}/${segment(first.name)}`;
  return first.isDirectory()
    ? firstPage(join(directory, first.name), next)
    : next;
}

/**
 * A file as one language serves it: its translation, or the English original.
 * The pages themselves are the same in every language, so every walk below
 * goes through the English tree.
 */
function read(tree: string, file: string) {
  const translated = join(docs, tree, relative(docs, file));
  return readFileSync(existsSync(translated) ? translated : file, 'utf8');
}

/** Folder URL → [directory, `.navigation.yml` title], for one tree. */
function folders(tree: string, directory = docs, url = '') {
  const found = new Map<string, { directory: string; title: string }>();
  for (const entry of entries(directory)) {
    if (!entry.isDirectory()) continue;
    if (directory === docs && entry.name in TREES) continue;
    const path = join(directory, entry.name);
    // Git keeps no empty folder, and Content serves none.
    if (!entries(path).length) continue;
    // The decision log is one page, not a group.
    if (entries(path).some((child) => child.name === 'index.md')) continue;
    const folderUrl = `${url}/${segment(entry.name)}`;
    const yaml = read(tree, join(path, '.navigation.yml'));
    const title = /^title:\s*(.+)$/m
      .exec(yaml)?.[1]
      ?.trim()
      .replace(/^["']|["']$/g, '');
    assert.ok(title, `${path}/.navigation.yml has a title`);
    found.set(folderUrl, { directory: path, title });
    for (const [key, value] of folders(tree, path, folderUrl))
      found.set(key, value);
  }
  return found;
}

/**
 * Former URL → the page that claims it in `redirectFrom`, for one tree. Read
 * from the files to know which pages moved; the redirect itself is then
 * asked of the built site.
 */
function moved(tree: string, directory = docs, url = '') {
  const found = new Map<string, string>();
  for (const entry of entries(directory)) {
    if (directory === docs && entry.name in TREES) continue;
    const path = join(directory, entry.name);
    const next = urlIn(url, entry.name);
    if (entry.isDirectory()) {
      for (const [key, value] of moved(tree, path, next)) found.set(key, value);
      continue;
    }
    const yaml = /^---\n([\s\S]*?)\n---/.exec(read(tree, path))?.[1];
    const block = /^redirectFrom:\n((?:\s+- .+\n?)+)/m.exec(yaml ?? '')?.[1];
    for (const match of (block ?? '').matchAll(/- (.+)/g))
      found.set(match[1]!.trim(), next);
  }
  return found;
}

/** Every page URL the documentation serves, the same in every language. */
function served(directory = docs, url = ''): string[] {
  return entries(directory).flatMap((entry) => {
    if (directory === docs && entry.name in TREES) return [];
    const next = urlIn(url, entry.name);
    return entry.isDirectory()
      ? served(join(directory, entry.name), next)
      : [next];
  });
}

async function inBatches<T>(
  items: T[],
  size: number,
  run: (item: T) => Promise<void>
) {
  for (let index = 0; index < items.length; index += size)
    await Promise.all(items.slice(index, index + size).map(run));
}

export async function checkDocsStructure(page: Page, origin: string) {
  const snapshot = docsPathsBefore as string[];
  const formerIndexes = new Set(
    snapshot.filter(
      (path) =>
        path !== '/' && snapshot.some((other) => other.startsWith(`${path}/`))
    )
  );
  assert.equal(formerIndexes.size, 12, 'the snapshot names 12 folders');
  const pages = snapshot.filter((path) => !formerIndexes.has(path));

  const checked = Object.entries(TREES);
  for (const [tree, lead] of checked) {
    const byUrl = folders(tree);
    // A former URL that moved is claimed by the page it moved to.
    const movedTo = moved(tree);
    // A folder of small pages that became one page keeps its URL.
    const own = new Set(served());
    assert.deepEqual(
      [...formerIndexes].filter(
        (path) => !byUrl.has(path) && !movedTo.has(path) && !own.has(path)
      ),
      [],
      `${tree || 'en'}: every former index URL is a folder, a page, or moved`
    );
    const base = `${origin}${lead}${EDITION}`;

    // Redirects, to the exact first page — or to the page it moved to.
    await inBatches([...formerIndexes], 6, async (path) => {
      const response = await fetch(`${base}${path}`, { redirect: 'manual' });
      if (own.has(path)) {
        assert.equal(
          response.status,
          200,
          `${lead}${EDITION}${path} serves the page its folder became`
        );
        return;
      }
      const expected = `${lead}${EDITION}${
        byUrl.has(path)
          ? firstPage(byUrl.get(path)!.directory, path)
          : movedTo.get(path)
      }`;
      assert.deepEqual(
        [response.status, response.headers.get('location')],
        [301, expected],
        `${lead}${EDITION}${path} moves to its first page`
      );
    });

    // Every other page, where it was — or moved, with a 301 to its page.
    await inBatches(pages, 6, async (path) => {
      const response = await fetch(`${base}${path === '/' ? '' : path}`, {
        redirect: 'manual'
      });
      const to = movedTo.get(path);
      assert.deepEqual(
        to
          ? [response.status, response.headers.get('location')]
          : response.status,
        to ? [301, `${lead}${EDITION}${to}`] : 200,
        `${lead}${EDITION}${path} still serves, or moves (${response.status})`
      );
    });

    if (tree)
      for (const path of ENGLISH_ONLY) {
        const response = await page.goto(`${base}${path}`);
        assert.equal(response?.status(), 200, `${lead}${EDITION}${path}`);
        const notice = page
          .getByRole('status')
          .filter({ hasText: untranslatedNotice(tree) });
        assert.equal(
          await notice.count(),
          1,
          `${lead}${EDITION}${path} says it is not translated`
        );
      }

    // The overview: a card for every page of every section. This edition is
    // served under a prefix the Markdown's `path="/…"` does not carry.
    await page.goto(base);
    await hydrated(page);
    const cards = await page
      .locator('a:has([data-slot="card-title"])')
      .evaluateAll((anchors) =>
        anchors.map(
          (anchor) => new URL((anchor as HTMLAnchorElement).href).pathname
        )
      );
    assert.deepEqual(
      [...own].filter(
        (path) =>
          path.split('/').length > 2 &&
          !path.startsWith('/adr/') &&
          !cards.includes(`${lead}${EDITION}${path}`)
      ),
      [],
      `${tree || 'en'}: the overview has a card for every page of a section`
    );

    // The sidebar, with every group open (`fixed`) and every folder in it
    // unfolded: each folder's own title and the entries directly under it.
    await page.goto(`${base}/reference/configuration?fixture-sidebar=fixed`);
    await hydrated(page);
    await page.locator('[data-duxt-sidebar-group]').first().waitFor();
    // One folder at a time, in reading order: below a group only one folder
    // per level stays open (#239), so the tree cannot be unfolded all at
    // once. Each folder is read while it is open and marked, and the next
    // unread one is a child of it before it is a sibling, so nothing is folded
    // away before it has been read.
    const unread = page.locator(
      '[data-duxt-sidebar] [data-duxt-navigation-folder]:not([data-check-read]) > [data-state] > button'
    );
    const drawn: { title: string; entries: string[] }[] = [];
    // Every destination the sidebar offers, gathered at each step: opening a
    // folder folds its sibling and unmounts that folder's links, so a read
    // after the walk would see only the last branch (review of #239).
    const links = new Set<string>();
    const gather = async () => {
      for (const link of await page
        .locator('[data-duxt-sidebar] a')
        .evaluateAll((anchors) =>
          anchors.map(
            (anchor) => new URL((anchor as HTMLAnchorElement).href).pathname
          )
        ))
        links.add(link);
    };
    await gather();
    for (let round = 0; round < 200 && (await unread.count()); round++) {
      const button = unread.first();
      if ((await button.getAttribute('data-state')) !== 'open')
        await button.click();
      await button.locator('xpath=../..').locator('ul').first().waitFor();
      drawn.push(
        await button.evaluate((trigger) => {
          const item = trigger.closest('[data-duxt-navigation-folder]')!;
          item.setAttribute('data-check-read', '');
          const titleOf = (element: Element) => {
            const title = element
              .querySelector('[data-duxt-navigation-title]')
              ?.cloneNode(true) as Element | undefined;
            title?.querySelector('[data-duxt-since]')?.remove();
            return title?.textContent?.trim() ?? '';
          };
          return {
            title: titleOf(item),
            entries: [...(item.querySelector('ul')?.children ?? [])].map(
              (child) => {
                const folder = child.querySelector(
                  '[data-duxt-navigation-folder]'
                );
                return titleOf(folder ?? child);
              }
            )
          };
        })
      );
      await gather();
    }
    assert.equal(
      await unread.count(),
      0,
      `${tree || 'en'}: every folder opens`
    );
    const groups = await page
      .locator(
        '[data-duxt-sidebar-group]:not(:has([data-duxt-sidebar-group-link]))'
      )
      .evaluateAll((items) =>
        items.map((item) => ({
          // The group's own label is the first truncated text in it.
          title: item.querySelector('.truncate')?.textContent?.trim() ?? '',
          entries: [...(item.querySelector('ul')?.children ?? [])].map(
            (child) => {
              const title = child
                .querySelector('[data-duxt-navigation-title]')
                ?.cloneNode(true) as Element | undefined;
              title?.querySelector('[data-duxt-since]')?.remove();
              return title?.textContent?.trim() ?? '';
            }
          )
        }))
      );
    const expected = [...byUrl.values()].map((folder) => folder.title);
    assert.ok(expected.length, `${tree || 'en'}: the docs have sections`);
    assert.deepEqual(
      expected.filter(
        (title) => !groups.some((heading) => heading.title === title)
      ),
      [],
      `${tree || 'en'}: the sidebar draws every section by its .navigation.yml title (${groups.map((heading) => heading.title).join(', ')})`
    );
    for (const heading of [...groups, ...drawn]) {
      assert.ok(
        heading.entries.length,
        `${tree || 'en'}: ${heading.title} has entries`
      );
      assert.ok(
        !heading.entries.includes(heading.title),
        `${tree || 'en'}: ${heading.title} does not list itself (${heading.entries.join(', ')})`
      );
    }
    assert.deepEqual(
      [...links].filter((link) => {
        const path = link.slice(`${lead}${EDITION}`.length);
        return formerIndexes.has(path) && !own.has(path);
      }),
      [],
      `${tree || 'en'}: no sidebar entry is a former index URL`
    );
  }
  console.log(
    `Docs structure (#223), from the checkout in ${checked.length} of ${Object.keys(TREES).length} languages: ${formerIndexes.size} former index URLs move to their first page, ${pages.length} pages serve where they were, folders are titled headings that do not list themselves.`
  );
}
