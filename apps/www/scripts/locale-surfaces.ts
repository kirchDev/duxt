/**
 * Every place that shows a page, asked for every kind of page.
 *
 * The rule is one: a surface shows the version of a page its reader gets when
 * they open it. It was broken in one surface after another, so this file holds
 * all of them in one table, and `apps/www/tests/locale-surfaces.test.ts` fails
 * for a file that reads content by name and is in no row.
 *
 * What is compared is the text about a page. The order of a list, and where an
 * entry of the sidebar or of a search leads, are not.
 *
 * `check-locales.ts` runs `checkSurfaces` against each built copy of
 * `apps/fixtures/chinese-translated`. Every version of a page there says in its
 * title, its description and its body which one it is.
 */
import { JSDOM } from 'jsdom';
import { hydrated, type Page } from './browser.ts';

const WORDS = {
  original: 'Urtext',
  reader: 'Reader',
  english: 'English',
  german: 'German'
} as const;
type Version = keyof typeof WORDS;

/** What the language menu calls the languages of the fixture. */
const LANGUAGES: Record<string, string> = {
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  'en-GB': 'English (UK)',
  'de-DE': 'Deutsch'
};

interface PageCase {
  path: string;
  /** What follows the version's word in the title. */
  name: string;
  /** The versions the fixture has. */
  has: Version[];
  /** Those that opted out of search. */
  hidden?: Version[];
  /** Those that only list the pages below, so that the address redirects. */
  overview?: Version[];
}

export const CASES = {
  translated: {
    path: '/both',
    name: 'both',
    has: ['original', 'reader', 'english']
  },
  'in the configured fallback': {
    path: '/guide',
    name: 'guide',
    has: ['original', 'english', 'german']
  },
  'in one third language': {
    path: '/english',
    name: 'english',
    has: ['original', 'english']
  },
  'in a third language only': {
    path: '/english-only',
    name: 'exclusive',
    has: ['english']
  },
  'original only': { path: '/alone', name: 'alone', has: ['original'] },
  'hidden translation': {
    path: '/private',
    name: 'private',
    has: ['original', 'reader'],
    hidden: ['reader']
  },
  'retired index': {
    path: '/retired-index',
    name: 'retired',
    has: ['original'],
    overview: ['original']
  },
  'index retired in every language': {
    path: '/shared-index',
    name: 'shared',
    has: ['original', 'english'],
    overview: ['original', 'english']
  },
  'index that is an article elsewhere': {
    path: '/replaced-index',
    name: 'replaced',
    has: ['original', 'english'],
    overview: ['original']
  },
  'folder without a name': { path: '/folder-name', name: 'folder', has: [] }
} satisfies Record<string, PageCase>;

/** What the sidebar calls a folder for a reader who cannot read the original. */
const FOLDERS: Record<string, string> = {
  '/retired-index': 'Retired Index',
  '/shared-index': 'English shared',
  '/folder-name': 'Folder Name'
};

/** What a reader finds at the address of a page. */
type State =
  /** A version in a language that is not the other Chinese script. */
  | 'served'
  /** The original in the other script, because nothing else has the page. */
  | 'foreign'
  /** A version that opted out of search. */
  | 'hidden'
  /** A redirect to the first page below. */
  | 'redirected'
  /** No page. */
  | 'absent';

/** What a surface shows of it. */
type Cell =
  /** The version the reader gets, in every part the surface has. */
  | 'version'
  /** Its title and nothing else. */
  | 'title'
  /** A folder, by a name in a language the reader reads or by its path. */
  | 'folder'
  | 'redirect'
  | 'nothing';

type Part = 'title' | 'description' | 'body';

interface CheckedSurface {
  /** The files that read content for it, below `packages/`. */
  files: string[];
  parts: Part[];
  /** The tree of the original in translation; other readers keep its titles. */
  otherScriptOnly?: true;
  shows: Record<State, Cell>;
}

const LIST: Record<State, Cell> = {
  served: 'version',
  foreign: 'title',
  hidden: 'nothing',
  redirected: 'nothing',
  absent: 'nothing'
};
const DOCUMENT: Record<State, Cell> = {
  served: 'version',
  foreign: 'version',
  hidden: 'version',
  redirected: 'nothing',
  absent: 'nothing'
};
const TREE: Record<State, Cell> = { ...LIST, hidden: 'version' };
const docs = 'duxt/server/utils/mcp-docs.ts';

export const SURFACES = {
  'HTML page': {
    files: [
      'duxt/app/components/DuxtContentPage.vue',
      'duxt/app/composables/useDuxtCollection.ts',
      'duxt/app/middleware/duxt-section-layout.global.ts',
      'duxt/build/content/section-redirects.ts',
      'duxt/build/sources/sources-resolve.ts',
      'duxt/modules/redirects.ts'
    ],
    parts: ['title', 'description', 'body'],
    shows: { ...DOCUMENT, redirected: 'redirect' }
  },
  'client navigation': {
    files: [],
    parts: ['title', 'body'],
    shows: { ...DOCUMENT, redirected: 'redirect' }
  },
  sidebar: {
    files: ['duxt/app/composables/useDuxtNavigation.ts'],
    parts: ['title'],
    otherScriptOnly: true,
    shows: { ...TREE, redirected: 'folder' }
  },
  'search dialog': {
    files: [
      'duxt/app/composables/useDuxtSearch.ts',
      'duxt/app/utils/search-scope.ts'
    ],
    parts: ['title', 'body'],
    shows: LIST
  },
  'search dialog, approximate': {
    files: ['duxt/app/composables/useFuzzySearch.ts'],
    parts: ['title', 'body'],
    shows: LIST
  },
  'Markdown address': {
    files: [
      'duxt/server/middleware/raw-markdown.ts',
      'duxt/server/utils/doc-page.ts'
    ],
    parts: ['body'],
    shows: DOCUMENT
  },
  'llms.txt': {
    files: [
      'duxt/server/routes/llms.txt.get.ts',
      'duxt/server/utils/llms-pages.ts'
    ],
    parts: ['title', 'description'],
    shows: LIST
  },
  'llms-full.txt': {
    files: ['duxt/server/routes/llms-full.txt.get.ts'],
    parts: ['title', 'description', 'body'],
    shows: { ...DOCUMENT, hidden: 'nothing' }
  },
  'MCP list_pages': {
    files: ['duxt/server/mcp/tools/list-pages.ts', docs],
    parts: ['title', 'description'],
    // It is the tree, which `navigation: false` governs and `search: false` not.
    shows: TREE
  },
  'MCP search_docs': {
    files: ['duxt/server/mcp/tools/search-docs.ts', docs],
    parts: ['title', 'description', 'body'],
    shows: LIST
  },
  'MCP read_page': {
    files: ['duxt/server/mcp/tools/read-page.ts'],
    parts: ['title', 'description', 'body'],
    shows: DOCUMENT
  },
  'rss.xml': {
    files: [
      'duxt/server/routes/rss.xml.get.ts',
      'duxt/server/utils/rss-pages.ts'
    ],
    parts: ['title', 'description'],
    // A feed has every article once, under the language it was written in.
    shows: { ...DOCUMENT, foreign: 'nothing' }
  }
} satisfies Record<string, CheckedSurface>;
type SurfaceName = keyof typeof SURFACES;

/** The rest, with the check that covers it. */
export const ELSEWHERE: Record<string, { files: string[]; check: string }> = {
  'landing page': {
    files: ['duxt/app/pages/index.vue'],
    check: 'checkBetween and checkOriginal in check-locales.ts'
  },
  partials: {
    files: ['duxt/app/components/content/Partial.vue'],
    check: 'checkBetween and checkOriginal in check-locales.ts'
  },
  'Meilisearch and Typesense dialogs': {
    files: [
      'duxt-meilisearch/app/composables/useMeilisearchSearch.ts',
      'duxt-typesense/app/composables/useTypesenseSearch.ts'
    ],
    check: 'tests/composable.test.ts of both packages'
  },
  'search records, one set per language': {
    files: ['duxt/modules/search-records.ts'],
    check: 'packages/duxt/tests/search-records.test.ts'
  },
  'edition and version links, by address': {
    files: [
      'duxt/app/components/DuxtVersion.vue',
      'duxt/app/composables/useDuxtEdition.ts',
      'duxt/app/composables/useDuxtVersion.ts',
      'duxt/app/utils/published-page.ts',
      'duxt/modules/edition-counterparts.ts'
    ],
    check: 'packages/duxt/tests/edition-counterparts.test.ts'
  },
  'title in the notice of a page missing from a version': {
    files: ['duxt/app/components/DuxtVersionNotice.vue'],
    check: 'checkVersionNotice in check-interactive.ts'
  },
  'edit link and dates of the page on screen': {
    files: ['duxt/app/components/DuxtPageInfo.vue'],
    check: 'reads the collection the HTML page came from'
  },
  'sitemap, by address': {
    files: ['duxt/modules/runtime/docs-root-sitemap.ts'],
    check: 'apps/www/scripts/check-seo.ts'
  },
  'prerendered addresses': {
    files: [
      'duxt/build/prerender/build.ts',
      'duxt/modules/runtime/static-export/plugin.ts'
    ],
    check: 'packages/duxt/tests/markdown-paths.test.ts'
  },
  'warning about translations nobody reads': {
    files: ['duxt/build/config/stranded-locales.ts'],
    check: 'packages/duxt/tests/stranded-locales.test.ts'
  },
  wiki: {
    files: [
      'duxt-wiki/app/components/content/Query.vue',
      'duxt-wiki/app/composables/useWikiLinks.ts',
      'duxt-wiki/app/composables/useWikiPages.ts',
      'duxt-wiki/server/plugins/wiki-markdown.ts',
      'duxt-wiki/server/utils/infobox.ts',
      'duxt-wiki/server/utils/wiki.ts',
      'duxt-wiki/wiki-viewer.ts',
      'duxt-wiki/wikilink-resolution.ts'
    ],
    check: 'the tests of packages/duxt-wiki'
  },
  'no text for a reader of the site': {
    files: [
      'duxt-api-reference/app/components/DuxtOperationDemo.vue',
      'duxt-posthog/app/plugins/posthog.client.ts',
      'duxt-wiki/module.ts',
      'duxt/build/cli/content-pack.ts',
      'duxt/build/cli/report.ts',
      'duxt/build/content/content-cache.ts',
      'duxt/build/content/content-compatibility.ts',
      'duxt/build/mermaid/setup.ts',
      'duxt/modules/git-meta.ts',
      'duxt/modules/runtime/shared-runtime-config/plugin.ts',
      'duxt/modules/validate.ts',
      'duxt/server/devtools/content.ts',
      'duxt/server/devtools/render/sources.ts',
      'duxt/server/devtools/sources.ts',
      'duxt/server/health/ready.ts'
    ],
    check: 'operators and maintainers read these'
  }
};

export interface SurfaceSite {
  origin: string;
  /** The locale the site is written in. */
  original: string;
  /** The locale in the other Chinese script. */
  reader: string;
  /** The fallback `i18n/i18n.config.ts` configures. */
  fallback: 'en-GB' | 'de-DE';
  /** A page, in the browser of somebody who reads `locale` where that is given. */
  open: (width: number, locale?: string) => Promise<Page>;
  fail: (message: string) => void;
}

/** The versions each reader is given, best first, written out by hand. */
function readers(site: SurfaceSite): Record<string, Version[]> {
  const english = site.fallback === 'en-GB';
  return {
    [site.reader]: english
      ? ['reader', 'english', 'german', 'original']
      : ['reader', 'german', 'english', 'original'],
    [site.original]: english ? ['original', 'english'] : ['original', 'german'],
    'en-GB': english
      ? ['english', 'original']
      : ['english', 'german', 'original'],
    'de-DE': english
      ? ['german', 'english', 'original']
      : ['german', 'original']
  };
}

const titleOf = ({ name }: PageCase, version: Version) =>
  name === 'alone' ? 'Only written once' : `${WORDS[version]} ${name}`;

/** The text of a page or a list, as one surface gives it to one reader. */
interface Answer {
  /** What the surface says about the page, or nothing. */
  text?: string;
  /** Where the address led, when it was not the page's own. */
  target?: string;
}

/** A page as delivered, without its data. */
export function withoutData(html: string): Document {
  const { document } = new JSDOM(html).window;
  for (const data of document.querySelectorAll('script, style')) data.remove();
  return document;
}

/** The text of a page, each piece set apart from the next. */
function plain(html: string): string {
  const document = withoutData(html);
  const texts = document.createTreeWalker(document, 4 /* SHOW_TEXT */);
  const pieces: string[] = [];
  while (texts.nextNode()) pieces.push(texts.currentNode.nodeValue ?? '');
  return pieces.join(' ').replace(/\s+/g, ' ');
}

async function mcp(origin: string) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream'
  };
  const send = (body: object) =>
    fetch(`${origin}/mcp`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', ...body })
    });
  const hello = await send({
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'duxt-locales-check', version: '0' }
    }
  });
  await hello.text();
  const session = hello.headers.get('mcp-session-id');
  if (session) headers['mcp-session-id'] = session;
  await (await send({ method: 'notifications/initialized' })).text();
  let id = 1;
  return async (name: string, args: Record<string, unknown>) => {
    const response = await send({
      id: ++id,
      method: 'tools/call',
      params: { name, arguments: args }
    });
    const body = await response.text();
    const json = /^data: (.*)$/m.exec(body)?.[1] ?? body;
    const { result } = JSON.parse(json) as {
      result?: { isError?: boolean; content: { text: string }[] };
    };
    if (!result) throw new Error(`${name} answered ${body.slice(0, 200)}`);
    return {
      failed: Boolean(result.isError),
      text: result.content.map((part) => part.text).join('\n')
    };
  };
}

/** Ask every surface of one built site for every page, as every reader. */
export async function checkSurfaces(site: SurfaceSite): Promise<number> {
  const { origin, fail } = site;
  const cases = Object.entries(CASES) as [string, PageCase][];
  const get = async (path: string) => (await fetch(origin + path)).text();
  const call = await mcp(origin);
  const [index, full, feed] = await Promise.all([
    get('/llms.txt'),
    get('/llms-full.txt'),
    get('/rss.xml')
  ]);
  let checked = 0;

  await Promise.all(
    Object.entries(readers(site)).map(async ([locale, order]) => {
      const otherScript = locale === site.reader;
      const lead = locale === site.original ? '' : `/${locale}`;
      const prefix = lead || '/';
      const own = (word: string) => new RegExp(`\\b${word}\\b`);
      const titles = (page: PageCase) =>
        (Object.keys(WORDS) as Version[]).map((version) =>
          titleOf(page, version)
        );

      const [listed, found] = await Promise.all([
        call('list_pages', { prefix, limit: 100 }),
        call('search_docs', { prefix, query: 'body', limit: 100 })
      ]);
      /** The lines of a listing that lead to one address. */
      const block = (text: string, start: string) => {
        const lines = text.split('\n');
        const at = lines.findIndex((line) => line.startsWith(start));
        if (at < 0) return {};
        const next = lines
          .slice(at + 1)
          .findIndex((line) => /^- |^$/.test(line));
        return {
          text: lines.slice(at, next < 0 ? undefined : at + 1 + next).join('\n')
        };
      };

      const page = await site.open(1280);
      try {
        // The sidebar is drawn beside the pages of a section or a group.
        await page.goto(`${origin}${lead}/guide`);
        await hydrated(page);
        const sidebar = await page
          .locator('[data-duxt-sidebar] a, [data-duxt-sidebar] button')
          .allTextContents();
        const search = async (term: string) => {
          await page.keyboard.press('Control+k');
          const dialog = page.getByRole('dialog');
          await dialog.locator('input').first().fill(term);
          await dialog
            .locator('[aria-busy="false"]', { hasText: term })
            .waitFor({ timeout: 15_000 });
          await dialog.getByRole('option').first().waitFor({ timeout: 15_000 });
          const rows = await dialog.getByRole('option').allTextContents();
          await page.keyboard.press('Escape');
          await dialog.waitFor({ state: 'detached' });
          return rows;
        };
        const exact = await search('body');
        const approximate = await search('bodyx');
        const rowFor = (rows: string[], entry: PageCase): Answer => {
          const text = rows
            .filter((row) => titles(entry).some((title) => row.includes(title)))
            .join('\n');
          return text ? { text } : {};
        };

        const read: Record<
          SurfaceName,
          (entry: PageCase, route: string) => Promise<Answer> | Answer
        > = {
          'HTML page': async (_, route) => {
            const response = await fetch(origin + route, {
              redirect: 'manual',
              headers: { accept: 'text/html' }
            });
            const target = response.headers.get('location');
            if (target) return { target: new URL(target, origin).pathname };
            if (response.status !== 200) return {};
            const body = await response.text();
            const head = [
              ...body.matchAll(
                /<title>[^<]*|<meta[^>]*(?:title|description)"[^>]*>|<script[^>]*ld\+json[^>]*>[\s\S]*?<\/script>/g
              )
            ].join('\n');
            return {
              text: `${head}\n${/<article[\s\S]*<\/article>/.exec(body)?.[0] ?? plain(body)}`
            };
          },
          'client navigation': async (_, route) => {
            await page.evaluate(async (to) => {
              const { useNuxtApp } = window as unknown as {
                useNuxtApp: () => {
                  $router: { push: (to: string) => Promise<unknown> };
                };
              };
              await useNuxtApp().$router.push(to);
            }, route);
            await page.waitForTimeout(250);
            const at = new URL(page.url()).pathname;
            if (at !== route) return { target: at };
            const text = await page.locator('main').first().innerText();
            return /^\s*404\b/.test(text) ? {} : { text };
          },
          sidebar: (entry) => rowFor(sidebar, entry),
          'search dialog': (entry) => rowFor(exact, entry),
          'search dialog, approximate': (entry) => rowFor(approximate, entry),
          'Markdown address': async (_, route) => {
            const response = await fetch(`${origin}${route}.md`);
            const markdown = response.headers
              .get('content-type')
              ?.startsWith('text/markdown');
            return markdown ? { text: await response.text() } : {};
          },
          'llms.txt': (_, route) => {
            const text = index
              .split('\n')
              .find((line) => line.includes(`.test${route}.md)`));
            return text ? { text } : {};
          },
          'llms-full.txt': (_, route) => {
            const text = full
              .split('\n---\n')
              .find((part) => part.includes(`.test${route}\n`));
            return text ? { text } : {};
          },
          'MCP list_pages': (_, route) => block(listed.text, `- ${route} `),
          'MCP search_docs': (_, route) => block(found.text, `- ${route} `),
          'MCP read_page': async (_, route) => {
            const { failed, text } = await call('read_page', { path: route });
            return failed ? {} : { text };
          },
          'rss.xml': (_, route) => {
            const text = feed
              .split('<item>')
              .find((item) => item.includes(`.test${route}</link>`));
            return text ? { text } : {};
          }
        };

        for (const [kind, entry] of cases) {
          const version = order.find((candidate) =>
            entry.has.includes(candidate)
          );
          const state: State =
            entry.name === 'folder' ||
            (version && entry.overview?.includes(version))
              ? 'redirected'
              : !version
                ? 'absent'
                : entry.hidden?.includes(version)
                  ? 'hidden'
                  : version === 'original' && otherScript
                    ? 'foreign'
                    : 'served';
          const route = lead + entry.path;

          for (const [name, surface] of Object.entries(SURFACES) as [
            SurfaceName,
            CheckedSurface
          ][]) {
            if (surface.otherScriptOnly && !otherScript) continue;
            // The tree is built from the original's pages.
            if (surface.otherScriptOnly && !entry.has.includes('original'))
              continue;
            checked++;
            const where = `${name} of ${route} (${kind}; ${site.original} falls back to ${site.fallback})`;
            let cell: Cell = surface.shows[state];
            // An article is in the feed once, under its own language.
            if (
              name === 'rss.xml' &&
              version !==
                {
                  [site.reader]: 'reader',
                  [site.original]: 'original',
                  'en-GB': 'english',
                  'de-DE': 'german'
                }[locale]
            )
              cell = 'nothing';

            const answer = await read[name](entry, route);
            const text = answer.text?.replace(/\s+/g, ' ');
            if (cell === 'redirect') {
              if (answer.target !== `${route}/inside`)
                fail(
                  `${where} leads to ${answer.target ?? 'a page'}, not to the first page below`
                );
              continue;
            }
            if (answer.target) {
              fail(`${where} redirects to ${answer.target}`);
              continue;
            }
            if (cell === 'folder') {
              const folder = FOLDERS[entry.path];
              if (!folder || !sidebar.some((line) => line.trim() === folder))
                fail(`${where} lacks a folder "${folder}"`);
              continue;
            }
            if (cell === 'nothing') {
              if (text) fail(`${where} is not empty: ${text.slice(0, 160)}`);
              continue;
            }
            if (!text) {
              fail(`${where} is empty`);
              continue;
            }
            if (
              cell === 'title' &&
              text.split(titleOf(entry, version!)).length !== 2
            )
              fail(`${where} is listed more than once: ${text.slice(0, 160)}`);
            for (const part of surface.parts) {
              const shows = part === 'title' || cell === 'version';
              const words =
                part === 'title'
                  ? titleOf(entry, version!)
                  : part === 'description' && entry.name === 'alone'
                    ? 'Urtext, no other language has it.'
                    : `${WORDS[version!]} ${part}`;
              if (shows !== text.includes(words))
                fail(
                  `${where} ${shows ? 'lacks' : 'shows'} "${words}": ${text.slice(0, 160)}`
                );
            }
            // Partials and names of the original reach the other languages, and
            // a page links to its neighbours in any language its reader reads.
            const alone = name !== 'HTML page' && name !== 'client navigation';
            for (const [other, word] of Object.entries(WORDS))
              if (
                otherScript &&
                (alone || other === 'original') &&
                (other !== version || cell === 'title') &&
                own(word).test(text)
              )
                fail(`${where} shows "${word}": ${text.slice(0, 160)}`);
          }
        }

        // Whatever else a list holds, it holds no word of an original.
        if (otherScript)
          for (const [name, lines] of [
            ['sidebar', sidebar],
            ['search dialog', exact],
            ['search dialog, approximate', approximate],
            ['MCP list_pages', listed.text.split('\n')],
            ['MCP search_docs', found.text.split('\n')],
            [
              'llms.txt',
              index.split('\n').filter((line) => line.includes(`.test${lead}/`))
            ]
          ] as const)
            for (const line of lines)
              if (line.includes(WORDS.original))
                fail(
                  `The ${name} for ${locale} (${site.fallback}) shows "${line.trim()}"`
                );
      } catch (error) {
        fail(
          `The surfaces for ${locale} (${site.fallback}) did not answer: ${String(error).split('\n').slice(0, 2).join(' ')}`
        );
      } finally {
        await page.close();
      }
    })
  );
  return checked;
}

/**
 * The Markdown a page hands out: what Copy Page puts on the clipboard, and the
 * addresses of "View as Markdown", of the assistants and of the alternate in
 * the head. Each has to answer with the version on the screen, which the
 * breadcrumb and the sidebar name in the reader's language.
 *
 * With `no_prefix` the address of a page is the same for every reader, so the
 * browser's language decides what is on the screen and only the address of the
 * Markdown can say who asked. There a page is also opened from its link in the
 * feed, which does name a language, and read on in every other one: the address
 * in the browser stays, and the Markdown has to follow the reader. They choose
 * the language in the header, as a reader does. `files` is a static export,
 * which has no server to ask the MCP tools of.
 */
export async function checkHandouts(
  site: SurfaceSite,
  strategy: 'prefix_except_default' | 'no_prefix',
  files = false
): Promise<number> {
  const { origin, fail } = site;
  const cases = (Object.values(CASES) as PageCase[]).filter(
    // An overview has no text of its own to hand out.
    ({ overview }) => !overview
  );
  const orders = readers(site);
  const leadOf = (locale: string) =>
    locale === site.original ? '' : `/${locale}`;
  const versionFor = (entry: PageCase, locale: string) =>
    orders[locale]?.find((candidate) => entry.has.includes(candidate));
  /**
   * What the tree calls a page. Only the reader of the other script finds more
   * than their own language beside the original's titles.
   */
  const listedAs = (entry: PageCase, locale: string) => {
    const own = orders[locale]![0]!;
    if (locale === site.reader)
      return titleOf(entry, versionFor(entry, locale)!);
    return titleOf(entry, entry.has.includes(own) ? own : 'original');
  };
  let checked = 0;

  /** A closed menu stays in the document while it fades out. */
  const menusGone = (page: Page) =>
    page.waitForFunction(
      () => !document.querySelector('[role="menu"]'),
      undefined,
      { timeout: 10_000 }
    );

  /** Open the language menu of the header, with a key where one is given. */
  const openLanguages = async (page: Page, key?: string) => {
    await menusGone(page);
    const label = await page.evaluate(() => {
      const { useNuxtApp } = window as unknown as {
        useNuxtApp: () => { $i18n: { t: (key: string) => string } };
      };
      return useNuxtApp().$i18n.t('duxt.locale.switch');
    });
    const trigger = page
      .locator('header')
      .getByRole('button', { name: label, exact: true });
    await (key ? trigger.press(key) : trigger.click());
    const menu = page.getByRole('menu');
    await menu.waitFor({ timeout: 10_000 });
    return menu.getByRole('menuitem');
  };

  /**
   * Choose a language in the header, on the page as it stands. The address
   * belongs to every language here, so it has to stay what it was.
   */
  const switchTo = async (page: Page, locale: string, key?: string) => {
    const address = page.url();
    const before = await page.locator('html').getAttribute('lang');
    const entries = await openLanguages(page, key);
    const marked = await entries.evaluateAll((items) =>
      items
        .filter((item) => {
          const mark = item.lastElementChild;
          return mark && getComputedStyle(mark).opacity !== '0';
        })
        .map((item) => item.textContent?.trim())
    );
    if (marked.join() !== LANGUAGES[before!])
      fail(`The languages of ${address} in ${before} mark "${marked.join()}"`);

    const entry = entries.filter({ hasText: LANGUAGES[locale]! });
    if (key) {
      const focused = () =>
        entry.evaluate((item) => item === document.activeElement);
      for (let left = await entries.count(); left && !(await focused()); left--)
        await page.keyboard.press('ArrowDown');
      await page.keyboard.press(key);
    } else await entry.click();

    await menusGone(page);
    await page
      .locator(`html[lang="${locale}"]`)
      .waitFor({ state: 'attached', timeout: 10_000 })
      .catch(() => {
        throw new Error(`Choosing ${locale} on ${address} leaves it ${before}`);
      });
    if (page.url() !== address)
      fail(`Choosing ${locale} on ${address} leads to ${page.url()}`);
  };

  /** Follow a link within the site, and say which language it ends in. */
  const follow = (page: Page, path: string) =>
    page.evaluate(async (to) => {
      const { useNuxtApp } = window as unknown as {
        useNuxtApp: () => {
          $i18n: { locale: { value: string } };
          $router: { push: (to: string) => Promise<unknown> };
        };
      };
      const { $i18n, $router } = useNuxtApp();
      await $router.push(to);
      return $i18n.locale.value;
    }, path);

  /** Use every control of the page on the screen, which `locale` reads. */
  const use = async (
    page: Page,
    entry: PageCase,
    locale: string,
    where: string
  ) => {
    const version = versionFor(entry, locale)!;
    const words = `${WORDS[version]} body`;
    const expected = `${leadOf(locale)}${entry.path}.md`;
    await page
      .locator(`html[lang="${locale}"]`)
      .waitFor({ state: 'attached', timeout: 10_000 });
    await page
      .locator('h1', { hasText: titleOf(entry, version) })
      .waitFor({ timeout: 10_000 });
    await page
      .locator('article', { hasText: words })
      .first()
      .waitFor({ timeout: 10_000 });

    // The tree is built from the original's pages, and the sidebar is drawn
    // beside the pages of a group.
    const beside = entry === CASES['in the configured fallback'];
    const listed = {
      breadcrumb: [entry],
      sidebar: beside ? [entry, CASES.translated] : []
    };
    const readTitles = () =>
      page.evaluate(() => {
        const texts = (selector: string) =>
          Array.from(
            document.querySelectorAll(selector),
            (item) => item.textContent?.trim() ?? ''
          );
        return {
          breadcrumb: texts('[data-slot="breadcrumb-page"]'),
          sidebar: texts('[data-duxt-sidebar-tree] a')
        };
      });
    const expectedTitles = Object.entries(listed).flatMap(([place, pages]) =>
      pages
        .filter(({ has }) => has.includes('original'))
        .map((listing) => ({
          place: place as keyof typeof listed,
          title: listedAs(listing, locale)
        }))
    );
    checked += expectedTitles.length;
    let titles = await readTitles();
    const missing = () =>
      expectedTitles.filter(
        ({ place, title }) => !titles[place].includes(title)
      );
    // The tree is fetched apart from the article.
    for (let left = 20; left && missing().length; left--) {
      await page.waitForTimeout(100);
      titles = await readTitles();
    }
    for (const { place, title } of missing())
      fail(
        `The ${place} on ${where} shows "${titles[place].join(', ')}", not "${title}"`
      );

    await page.evaluate(() => {
      const seen = window as { duxtCopied?: string; duxtOpened?: string };
      seen.duxtCopied = seen.duxtOpened = undefined;
    });
    const control = page.locator('[data-duxt-copy-page]').first();
    await control.locator('button:not([aria-haspopup])').click();
    const copied = await page.waitForFunction(
      () => (window as { duxtCopied?: string }).duxtCopied,
      undefined,
      { timeout: 10_000 }
    );
    await control.locator('button[aria-haspopup]').click();
    const menu = page.getByRole('menu');
    const view = await menu.locator('a').first().getAttribute('href');
    await menu.getByRole('group').getByRole('menuitem').first().click();
    const opened = await page.evaluate(
      () => (window as { duxtOpened?: string }).duxtOpened ?? ''
    );
    const alternate = await page
      .locator('head link[rel="alternate"][type="text/markdown"]')
      .getAttribute('href');

    checked += 4;
    const text = String(await copied.jsonValue());
    if (!text.includes(words))
      fail(`Copy Page on ${where} copies "${text.slice(0, 80)}"`);
    if (!decodeURIComponent(opened).includes(`${origin}${expected}`))
      fail(`An assistant opened on ${where} is sent ${opened}`);
    for (const [name, href] of [
      ['View as Markdown', view],
      ['The alternate', alternate]
    ]) {
      if (href !== expected)
        fail(`${name} on ${where} leads to ${href}, not ${expected}`);
      const answer = await (await fetch(origin + href)).text();
      if (!answer.includes(words))
        fail(`${name} on ${where} answers "${answer.slice(0, 80)}"`);
    }
  };

  // The links of the feed itself: what it calls an article is part of the case.
  const { path: article } = CASES.translated;
  const permalinks =
    strategy === 'no_prefix'
      ? [
          ...(await (await fetch(`${origin}/rss.xml`)).text()).matchAll(
            /<link>([^<]+)<\/link>/g
          )
        ]
          .map((match) => new URL(match[1]!).pathname)
          .filter((path) => path.endsWith(article) && path !== article)
      : [];
  if (
    strategy === 'no_prefix' &&
    permalinks.sort().join() !==
      [`/${site.reader}${article}`, '/en-GB' + article].sort().join()
  )
    fail(
      `The feed links ${article} as ${permalinks.join(', ') || 'nothing'} (written in ${site.original})`
    );

  await Promise.all(
    Object.entries(orders).map(async ([locale, order]) => {
      const lead = leadOf(locale);
      const about = `(${strategy}${files ? ', static' : ''}; written in ${site.original}, read in ${locale})`;
      const page = await site.open(1280, locale);
      try {
        await page.addInitScript(() => {
          const seen = window as { duxtCopied?: string; duxtOpened?: string };
          Object.defineProperty(navigator, 'clipboard', {
            value: {
              writeText: async (text: string) => void (seen.duxtCopied = text)
            }
          });
          window.open = (url) => {
            seen.duxtOpened = String(url);
            return null;
          };
        });
        for (const entry of cases) {
          const version = order.find((candidate) =>
            entry.has.includes(candidate)
          );
          // An export has no page where the site's own language has none.
          if (!version || (files && !entry.has.includes('original'))) continue;
          const route = (strategy === 'no_prefix' ? '' : lead) + entry.path;
          const where = `${route} ${about}`;
          await page.goto(origin + route);
          await hydrated(page);
          // Nobody could tell the build who reads its files; the switcher does.
          if (files) await switchTo(page, locale);
          await use(page, entry, locale, where);

          // Each language has an address of its own here, which a crawler
          // follows and a reader opens in a new tab.
          if (strategy === 'no_prefix' || entry !== CASES.translated) continue;
          const links = await (
            await openLanguages(page)
          ).evaluateAll((items) =>
            items.map((item) => [
              item.textContent?.trim(),
              item.closest('a')?.getAttribute('href')
            ])
          );
          checked++;
          for (const code of Object.keys(orders)) {
            const href = links.find(([name]) => name === LANGUAGES[code])?.[1];
            if (href !== leadOf(code) + article)
              fail(`The entry for ${code} on ${where} leads to ${href}`);
          }
          await page.keyboard.press('Escape');
          await menusGone(page);
        }

        // One page, opened under each of its addresses and then read on.
        for (const start of strategy === 'no_prefix'
          ? [article, ...permalinks]
          : []) {
          const named = start.slice(1, -article.length);
          const opened = named || (files ? site.original : locale);
          await page.goto(origin + start);
          await hydrated(page);
          await use(page, CASES.translated, opened, `${start} ${about}`);
          const others = Object.keys(orders).filter((code) => code !== opened);
          for (const [index, to] of [...others, opened].entries()) {
            // By pointer, and once with each key that chooses an entry.
            await switchTo(page, to, [undefined, 'Enter', 'Space'][index]);
            await use(
              page,
              CASES.translated,
              to,
              `${start}, switched to ${to} ${about}`
            );
          }

          // The choice lasts until a link of the feed names a language again.
          // German is nothing the feed calls this article, nor what an export
          // starts in, so only the choice leads to it.
          const chosen = 'de-DE';
          await switchTo(page, chosen);
          for (const [entry, to, expected] of [
            [CASES.translated, `${start}?from=menu#heading`, chosen],
            [CASES['in the configured fallback'], undefined, chosen],
            [CASES.translated, start, named || chosen],
            // Only an export returns to the reader's own language afterwards.
            ...(files
              ? [[CASES['in the configured fallback'], undefined, chosen]]
              : [])
          ] as [PageCase, string | undefined, string][]) {
            const target = to ?? entry.path;
            const where = `${target}, reached from ${start} in ${chosen} ${about}`;
            const reads = await follow(page, target);
            if (reads !== expected)
              fail(`${where} is in ${reads}, not ${expected}`);
            await use(page, entry, reads, where);
            // The query and the heading stay as well.
            if (target.includes('#')) {
              await switchTo(page, site.original);
              await switchTo(page, chosen);
            }
            if (files || to) continue;
            await page.reload();
            await hydrated(page);
            await use(page, entry, chosen, `${where}, opened anew`);
          }
          // The switcher is remembered, and the next page is opened anew.
          await switchTo(page, locale);
        }

        if (files) return;
        // What a listing calls a page is what reading its address returns.
        const call = await mcp(origin);
        const versions = (await call('list_versions', {})).text;
        const prefix =
          new RegExp(`${locale} → ([^,\\s]+)`).exec(versions)?.[1] ?? lead;
        for (const [tool, args] of [
          ['list_pages', { prefix, limit: 100 }],
          ['search_docs', { prefix, query: 'body', limit: 100 }]
        ] as const) {
          const { text } = await call(tool, args);
          const listed = [...text.matchAll(/^- (\S+) — ([^:\n]+)/gm)];
          for (const entry of cases) {
            const version = order.find((candidate) =>
              entry.has.includes(candidate)
            );
            if (!version || (tool === 'search_docs' && entry.hidden)) continue;
            const title = titleOf(entry, version);
            if (!listed.some((line) => line[2] === title))
              fail(`${tool} at ${prefix} does not list "${title}" ${about}`);
          }
          for (const [, path, title] of listed) {
            checked++;
            const answer = (await call('read_page', { path })).text;
            for (const line of [`title: "${title}"`, `path: "${path}"`])
              if (!answer.includes(line))
                fail(
                  `${tool} at ${prefix} lists "${title}" as ${path}, which read_page answers without ${line} ${about}`
                );
          }
        }
      } catch (error) {
        fail(
          `The Markdown handed out ${about} could not be read: ${String(error).split('\n').slice(0, 2).join(' ')}`
        );
      } finally {
        await page.close();
      }
    })
  );
  return checked;
}
