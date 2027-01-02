import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { createServer } from 'node:net';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { stageConsumerSite } from './consumer-site.ts';
import {
  checkPrefixedLanguage,
  checkServerLanguage,
  checkSharedAddressLanguage,
  openSite,
  readerPage,
  sees,
  settled,
  SHARED_ADDRESS_READERS,
  staticHost,
  withBrowser
} from './reader-language.ts';
import {
  checkIcons,
  removeIconPage,
  writeIconPage
} from './static-export-icons.ts';

/**
 * Does a static export hold what a server answers?
 *
 * `llms.txt`, `llms-full.txt`, `rss.xml` and each page's `.md` are handlers,
 * which Nitro's crawler never reaches, while every page links them.
 * `modules/static-export.ts` hands them to the prerenderer; this proves it on
 * a consumer's site, against the packed layer.
 *
 * The fixture has two locales, two versions and a feed. It is generated, then
 * built as a Node server, and the two are compared:
 *
 *  - each file is, byte for byte, what the server answers at that URL;
 *  - the export holds exactly the Markdown URLs listed below — the older
 *    version, the locale fallback and the `search: false` page, and neither
 *    the draft nor the folder's `.navigation.yml`;
 *  - every link an exported page, `llms.txt` or the feed carries to one of
 *    these files names a FILE of the export. A host's HTML fallback answering
 *    200 would hide a missing one, so nothing here asks a server.
 *
 * With `no_prefix` the feed links pages that no route list names, so the split
 * prerender has to write the same public files as the ordinary export, with
 * and without a trailing slash. With `prefix` neither of them writes a start
 * page at the root, where `404.html` picks the reader's language. The split
 * export also has to draw its icons without a server (`static-export-icons.ts`).
 *
 * And an export without a public URL fails naming the setting, unless the site
 * turned `nitro.prerender.failOnError` off: then the build is the site's call.
 *
 * A live preview window prints an address into the HTML. An export knows only
 * the configured URL, so the bar holds that one, or the path without one, and
 * the browser has to hydrate it unchanged.
 *
 * Every page hydrates in the language of its HTML, whatever the browser prefers
 * or the cookie holds (`reader-language.ts`).
 */
const CHECK = 'check:static-export';
const ORIGIN = 'https://static-export.example';
const COMPANIONS = '@kirchdev/duxt-a,@kirchdev/duxt-z';
const fixture = fileURLToPath(
  new URL('./static-export-fixture', import.meta.url)
);

const SECTION_REDIRECTS = [
  ['/en-GB/guide', '/en-GB/guide/install'],
  ['/de-DE/v1/guide', '/de-DE/v1/guide/install']
] as const;

const ROOT_FILES = ['/llms.txt', '/llms-full.txt', '/rss.xml'];
const EMPTY_PAGES = ['/en-GB/guide/empty', '/de-DE/guide/empty'];

/** Every URL of the fixture that serves Markdown; nothing else may be written. */
const MARKDOWN = [
  '/en-GB.md',
  '/en-GB/guide/install.md',
  // `search: false`: out of the indexes, readable at its own URL.
  '/en-GB/guide/unlisted.md',
  '/en-GB/guide/english-only.md',
  '/en-GB/news.md',
  '/en-GB/news/first.md',
  '/en-GB/news/second.md',
  // The older version, which no index lists.
  '/en-GB/v1.md',
  '/en-GB/v1/guide/install.md',
  '/en-GB/wiki.md',
  '/en-GB/wiki/bay.md',
  '/en-GB/wiki/log.md',
  '/de-DE.md',
  '/de-DE/guide.md',
  '/de-DE/guide/install.md',
  // Untranslated: the German URL serves the original.
  '/de-DE/guide/unlisted.md',
  '/de-DE/guide/english-only.md',
  '/de-DE/news.md',
  '/de-DE/news/first.md',
  '/de-DE/news/second.md',
  '/de-DE/news/sonder.md',
  '/de-DE/v1.md',
  '/de-DE/v1/guide/install.md',
  '/de-DE/wiki.md',
  '/de-DE/wiki/bay.md',
  '/de-DE/wiki/log.md'
];

const ENGLISH_FEED = {
  '/news/first': 'First entry',
  '/news/second': 'Second entry'
};
const GERMAN_FEED = {
  '/de-DE/news/first': 'Erster Eintrag',
  '/de-DE/news/second': 'Zweiter Eintrag',
  '/de-DE/news/sonder': 'Sonderausgabe'
};
const PREFIXED_FEED = {
  '/en-GB/news/first': 'First entry',
  '/en-GB/news/second': 'Second entry',
  ...GERMAN_FEED
};

const consumer = stageConsumerSite(CHECK);
const { site } = consumer;
const exported = join(site, '..', 'export');
const env = { NUXT_SITE_URL: ORIGIN, NUXT_PUBLIC_I18N_BASE_URL: ORIGIN };

/** Every file below `dir`, as the URL a static host serves it at. */
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map(
      (entry) =>
        `/${relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/')}`
    );
}

const isFile = (url: string) =>
  statSync(join(exported, url), { throwIfNoEntry: false })?.isFile() ?? false;

function config(
  options = '',
  strategy = 'prefix',
  layers: string[] = [],
  trailingSlash = true
) {
  writeFileSync(
    join(site, 'nuxt.config.ts'),
    `export default defineNuxtConfig({ extends: ${JSON.stringify([consumer.layer, ...layers])}, i18n: { strategy: ${JSON.stringify(strategy)}, trailingSlash: ${trailingSlash} }${options} });\n`
  );
}

function writeLayer(dir: string, name?: string, config = '{}') {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'nuxt.config.ts'), `export default ${config};\n`);
  if (name)
    writeFileSync(
      join(dir, 'package.json'),
      JSON.stringify({ name, version: '1.2.3' })
    );
}

function setFixtureGenerator(
  generator: false | { packages: false },
  locales?: string[]
) {
  writeFileSync(
    join(site, 'app/app.config.ts'),
    `import fixture from './fixture-config';\nexport default { duxt: { ...fixture.duxt, ...${JSON.stringify({ generator, locales })} } };\n`
  );
}

function nuxt(args: string[], variables: NodeJS.ProcessEnv = env) {
  const result = consumer.nuxt(args, {
    NUXT_SITE_URL: undefined,
    NUXT_PUBLIC_SITE_URL: undefined,
    NUXT_PUBLIC_I18N_BASE_URL: undefined,
    ...variables
  });
  return {
    ...result,
    // Keep the full log for assertions even when later warnings fill the tail.
    outputTail: result.output.slice(-8000),
    ok: result.status === 0
  };
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close(() =>
        typeof address === 'object' && address
          ? resolve(address.port)
          : reject(new Error(`${CHECK}: no free port`))
      );
    });
  });
}

/** The built site as a Node server, answering under the export's own origin. */
async function serve() {
  const port = await freePort();
  let log = '';
  const child = spawn(
    process.execPath,
    [join(site, '.output/server/index.mjs')],
    {
      cwd: site,
      env: {
        ...process.env,
        ...env,
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: String(port)
      },
      stdio: ['ignore', 'pipe', 'pipe']
    }
  );
  child.stdout.on('data', (chunk) => (log += chunk));
  child.stderr.on('data', (chunk) => (log += chunk));
  const base = `http://127.0.0.1:${port}`;

  const deadline = Date.now() + 60_000;
  for (;;) {
    if (child.exitCode !== null)
      throw new Error(`${CHECK}: the built server exited.\n${log}`);
    try {
      if ((await fetch(`${base}/robots.txt`)).ok) break;
    } catch {
      // Not listening yet.
    }
    if (Date.now() > deadline) {
      child.kill();
      throw new Error(`${CHECK}: the built server did not answer.\n${log}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  return {
    get: (url: string, init?: RequestInit) =>
      fetch(`${base}${encodeURI(url)}`, init),
    stop: () =>
      new Promise<void>((resolve) => {
        child.once('exit', () => resolve());
        child.kill();
      })
  };
}

/** A same-site link's path, or nothing for a link that leaves the site. */
function sitePath(href: string): string | undefined {
  const decoded = href.replaceAll('&amp;', '&');
  if (decoded.startsWith('//')) return undefined;
  if (decoded.startsWith('/')) return decoded.split(/[?#]/)[0];
  if (!decoded.startsWith(`${ORIGIN}/`) && decoded !== ORIGIN) return undefined;
  return new URL(decoded).pathname;
}

const machineFile = (path: string) =>
  path.endsWith('.md') || ROOT_FILES.includes(path);

function headingText(html: string): string | undefined {
  return JSDOM.fragment(html).querySelector('h1')?.textContent?.trim();
}

/** The address a page's live preview window was generated with. */
function windowAddress(dir: string, path: string): string | undefined {
  const html = readFileSync(join(dir, path, 'index.html'), 'utf8');
  return JSDOM.fragment(html)
    .querySelector('[data-duxt-window] span.truncate')
    ?.textContent?.trim();
}

function headMeta(html: string, name: string) {
  const { window } = new JSDOM(html);
  try {
    return Array.from(
      window.document.head.querySelectorAll(`meta[name="${name}"]`),
      (tag) => tag.getAttribute('content')
    );
  } finally {
    window.close();
  }
}

function checkFeed(
  dir: string,
  strategy: string,
  expected: Record<string, string>
) {
  const feed = readFileSync(join(dir, '/rss.xml'), 'utf8');
  const self = /<atom:link href="([^"]+)"/.exec(feed)?.[1];
  assert.equal(
    self,
    `${ORIGIN}/rss.xml`,
    `${CHECK}: ${strategy} feed self URL`
  );

  const entries = [...feed.matchAll(/<item>([\s\S]*?)<\/item>/g)];
  const items = new Map(
    entries.map(([, item]) => {
      const link = /<link>([^<]+)<\/link>/.exec(item!)?.[1];
      const guid = /<guid isPermaLink="true">([^<]+)<\/guid>/.exec(item!)?.[1];
      const title = /<title>([^<]+)<\/title>/.exec(item!)?.[1];
      assert.ok(title, `${CHECK}: ${strategy} feed item ${link} needs a title`);
      const path = link && sitePath(link);
      assert.ok(
        path &&
          statSync(join(dir, path, 'index.html'), {
            throwIfNoEntry: false
          })?.isFile(),
        `${CHECK}: ${strategy} feed links ${link}, which the export has no page for.`
      );
      assert.equal(
        link,
        `${ORIGIN}${path}`,
        `${CHECK}: ${strategy} absolute item URL`
      );
      assert.equal(
        guid,
        link,
        `${CHECK}: ${strategy} permalink GUID for ${link}`
      );
      const html = readFileSync(join(dir, path, 'index.html'), 'utf8');
      assert.equal(
        headingText(html),
        title,
        `${CHECK}: ${strategy} ${link} does not render ${title}.`
      );
      return [path, title] as const;
    })
  );
  assert.equal(
    items.size,
    entries.length,
    `${CHECK}: ${strategy} feed repeats a permalink`
  );
  assert.deepEqual(
    items,
    new Map(Object.entries(expected)),
    `${CHECK}: ${strategy} feed entries.\n${feed}`
  );
  return items;
}

async function checkHydratedPages(
  dir: string,
  pages: Iterable<readonly [string, string, string?]>,
  locale = 'de-DE'
) {
  await withBrowser(async (browser) => {
    for (const [path, title, destination] of pages) {
      const { page, mismatches } = await openSite(
        browser,
        ORIGIN,
        staticHost(dir),
        locale
      );
      await page.goto(`${ORIGIN}${path}`);
      if (destination) await page.waitForURL(`${ORIGIN}${destination}`);
      await settled(page);
      await sees(
        page,
        { title },
        `${CHECK}: page ${path} after hydration in a ${locale} browser`
      );
      assert.deepEqual(
        mismatches,
        [],
        `${CHECK}: ${path} hydrates cleanly in a browser set to ${locale}`
      );
      if (path === '/')
        await page
          .locator('[data-duxt-window] span.truncate')
          .getByText(`${ORIGIN}/${locale}/guide/install/`, { exact: true })
          .waitFor();
      const meta = (name: string) =>
        page
          .locator(`head meta[name="${name}"]`)
          .evaluateAll((tags) =>
            tags.map((tag) => tag.getAttribute('content'))
          );
      if (path === '/generator-fixture') {
        assert.deepEqual(await meta('generator'), ['Consumer']);
        assert.deepEqual(await meta('duxt-packages'), [COMPANIONS]);
      }
      if (path === '/news/first') {
        assert.deepEqual(await meta('generator'), ['duxt']);
        assert.deepEqual(await meta('duxt-packages'), [COMPANIONS]);
        const documentStart = await page.evaluate(() => performance.timeOrigin);
        await page
          .locator('a:is([href="/news"], [href="/news/"]):visible')
          .first()
          .click();
        await page.waitForURL(/\/news\/?$/);
        await page
          .getByRole('heading', { level: 1, name: 'Nachrichtenübersicht' })
          .waitFor();
        await page
          .locator('a:is([href="/news/first"], [href="/news/first/"]):visible')
          .first()
          .click();
        await page.waitForURL(/\/news\/first\/?$/);
        await page.getByRole('heading', { level: 1, name: title }).waitFor();
        assert.equal(
          await page.evaluate(() => performance.timeOrigin),
          documentStart,
          `${CHECK}: article and overview links navigate in the same document`
        );
        assert.deepEqual(await meta('generator'), ['duxt']);
        assert.deepEqual(await meta('duxt-packages'), [COMPANIONS]);
      }
      await page.close();
    }
  });
}

try {
  cpSync(fixture, site, { recursive: true });

  const part = process.env.CI_CHECK_PART;
  assert.ok(
    !part ||
      [
        'node',
        'no_prefix',
        'split',
        'split_slash',
        'split_prefix',
        'prefix_except_default',
        'prefix_and_default',
        'unconfigured',
        'tolerated',
        'compare'
      ].includes(part),
    'Unknown static export part'
  );
  const translatedArticle = '/de-DE/news/first';
  const translatedMarkdown = `${translatedArticle}.md`;
  if (!part || part === 'node') {
    config(
      `, nitro: { preset: 'node-server', prerender: { routes: [${JSON.stringify(translatedArticle)}, '/news'], crawlLinks: false } }`,
      'no_prefix'
    );
    const nodeBuild = nuxt(['build']);
    assert.ok(
      nodeBuild.ok,
      `${CHECK}: Node build with an explicit prerender failed (exit ${nodeBuild.status}).\n${nodeBuild.outputTail}`
    );
    const nodeFiles = files(join(site, '.output/public'));
    assert.ok(
      nodeFiles.includes(`${translatedArticle}/index.html`),
      `${CHECK}: Node did not prerender ${translatedArticle}`
    );
    assert.deepEqual(
      nodeFiles.filter((url) => url.endsWith('.md')),
      [],
      `${CHECK}: Node emitted Markdown assets while prerendering ${translatedArticle}`
    );
    const prerendered = readFileSync(
      join(site, '.output/public', translatedArticle, 'index.html'),
      'utf8'
    );
    assert.deepEqual(headMeta(prerendered, 'generator'), ['duxt']);
    const nodeServer = await serve();
    try {
      const missingPage = await nodeServer.get('/missing-generator-fixture', {
        headers: { accept: 'text/html' }
      });
      assert.equal(missingPage.status, 404);
      assert.match(
        missingPage.headers.get('content-type') ?? '',
        /^text\/html/
      );
      const html = await missingPage.text();
      assert.deepEqual(headMeta(html, 'generator'), ['duxt']);
      assert.deepEqual(headMeta(html, 'duxt-packages'), []);

      const response = await nodeServer.get(translatedMarkdown);
      assert.equal(
        response.status,
        200,
        `${CHECK}: Node answers ${translatedMarkdown}`
      );
      assert.equal(await response.text(), 'Das erste Ereignis.');

      // Beside prerendered pages, one that is rendered for its reader.
      await checkServerLanguage(
        ORIGIN,
        async ({ pathname }, headers) => {
          const answer = await nodeServer.get(pathname, { headers });
          return answer.ok
            ? {
                body: Buffer.from(await answer.arrayBuffer()),
                contentType: answer.headers.get('content-type') ?? ''
              }
            : undefined;
        },
        [
          ...SHARED_ADDRESS_READERS,
          {
            browser: 'de-DE',
            opens: '/guide/install',
            title: 'Installieren',
            lang: 'de-DE'
          }
        ]
      );
    } finally {
      await nodeServer.stop();
    }
  }
  writeLayer(
    join(site, 'generator-z'),
    '@kirchdev/duxt-z',
    `{ extends: ['../generator-a'] }`
  );
  writeLayer(join(site, 'generator-a'), '@kirchdev/duxt-a');
  writeLayer(join(site, 'generator-z-copy'), '@kirchdev/duxt-z');
  writeLayer(join(site, 'generator-missing'));
  writeLayer(join(site, 'generator-other'), '@fixture/unrelated');
  writeLayer(
    join(site, 'node_modules/@kirchdev/duxt-unextended'),
    '@kirchdev/duxt-unextended'
  );
  const layers = [
    './generator-z',
    './generator-z-copy',
    './generator-missing',
    './generator-other'
  ];
  mkdirSync(join(site, 'app/pages'));
  writeFileSync(
    join(site, 'app/pages/generator-fixture.vue'),
    `<script setup lang="ts">
useHead({ meta: [{ key: 'custom-generator', name: 'generator', content: 'Consumer' }] });
</script>
<template>
  <main>
    <h1>Consumer page</h1>
    <PackageManagers command="add https://example.org/pkg.tgz?ref=first" :managers="['npm']" />
    <PackageManagers command="add https://example.org/pkg.tgz?ref=first" :managers="['npm', 'yarn']" />
    <PackageManagers command="add https://example.org/pkg.tgz?ref=second" :managers="['npm', 'yarn']" />
    <PackageManagers command="add https://example.org/pkg.tgz?ref=second" :managers="['npm']" />
  </main>
</template>
`
  );
  const liveWindow = readerPage(
    'Live window',
    `<DuxtLiveWindow :tabs="[{ label: 'Guide', to: '/guide/install' }]" />`
  );
  writeFileSync(join(site, 'app/pages/live-window.vue'), liveWindow);
  cpSync(join(site, 'app/app.config.ts'), join(site, 'app/fixture-config.ts'));

  for (const [strategy, expected] of Object.entries({
    no_prefix: { ...ENGLISH_FEED, ...GERMAN_FEED },
    prefix_except_default: {
      ...ENGLISH_FEED,
      ...GERMAN_FEED,
      '/en-US/news/first': 'First entry',
      '/en-US/news/second': 'Second entry'
    },
    prefix_and_default: PREFIXED_FEED
  })) {
    if (part && part !== strategy) continue;
    if (strategy === 'prefix_except_default') {
      setFixtureGenerator({ packages: false }, ['en-GB', 'en-US', 'de-DE']);
      writeFileSync(join(site, 'app/pages/index.vue'), liveWindow);
    }
    if (strategy === 'prefix_and_default') setFixtureGenerator(false);
    const options =
      strategy === 'no_prefix'
        ? ", nitro: { prerender: { routes: ['/generator-fixture', '/live-window'] } }"
        : strategy === 'prefix_and_default'
          ? ", app: { head: { meta: [{ name: 'duxt-packages', content: 'Consumer' }] } }, nitro: { prerender: { routes: ['/de-DE/live-window'] } }"
          : ", nitro: { prerender: { routes: ['/de-DE/live-window'] } }";
    config(options, strategy, layers);
    // One strategy names its URL the other documented way, in the build alone.
    const generated = nuxt(
      ['generate'],
      strategy === 'prefix_and_default' ? { NUXT_SITE_URL: ORIGIN } : env
    );
    assert.ok(
      generated.ok,
      `${CHECK}: \`nuxt generate\` failed with ${strategy} (exit ${generated.status}).\n${generated.outputTail}`
    );
    const output = join(site, '.output/public');
    const items = checkFeed(output, strategy, expected);
    const article = readFileSync(
      join(output, translatedArticle, 'index.html'),
      'utf8'
    );
    assert.deepEqual(
      headMeta(article, 'generator'),
      strategy === 'prefix_and_default' ? [] : ['duxt']
    );
    assert.deepEqual(
      headMeta(article, 'duxt-packages'),
      strategy === 'no_prefix'
        ? [COMPANIONS]
        : strategy === 'prefix_and_default'
          ? ['Consumer']
          : []
    );
    if (strategy === 'no_prefix') {
      const custom = readFileSync(
        join(output, 'generator-fixture/index.html'),
        'utf8'
      );
      assert.deepEqual(headMeta(custom, 'generator'), ['Consumer']);
      assert.deepEqual(headMeta(custom, 'duxt-packages'), [COMPANIONS]);
      // The same command can offer different managers, in either render order.
      // Check the generated HTML, including the panels that start hidden.
      const { document } = new JSDOM(custom).window;
      assert.deepEqual(
        Array.from(
          document.querySelectorAll('[data-duxt-tab-panel]'),
          (panel) =>
            panel.querySelector('pre.shiki code span[style*="--shiki-light"]')
              ? panel.textContent.trim()
              : null
        ),
        [
          'npm install https://example.org/pkg.tgz?ref=first',
          'npm install https://example.org/pkg.tgz?ref=first',
          'yarn add https://example.org/pkg.tgz?ref=first',
          'npm install https://example.org/pkg.tgz?ref=second',
          'yarn add https://example.org/pkg.tgz?ref=second',
          'npm install https://example.org/pkg.tgz?ref=second'
        ],
        'Each package manager panel keeps its highlighted command'
      );
      // Nuxt stores resolved results through unstorage, which strips queries.
      // Even URL commands must keep separate results in the extracted payload.
      const payload = JSON.parse(
        readFileSync(join(output, 'generator-fixture/_payload.json'), 'utf8')
      ) as unknown[];
      let data = payload[(payload[0] as { data: number }).data];
      while (Array.isArray(data)) data = payload[data[1]];
      const highlights = Object.entries(data as Record<string, number>).filter(
        ([key]) => key.startsWith('package-managers-')
      );
      assert.equal(
        new Set(highlights.map(([key]) => key.split('?')[0])).size,
        4,
        'All four sets of commands keep distinct storage keys'
      );
      assert.deepEqual(
        highlights
          .map(([, index]) =>
            Object.keys(payload[index] as object)
              .sort()
              .join(',')
          )
          .sort(),
        ['npm', 'npm', 'npm,yarn', 'npm,yarn']
      );
      await checkHydratedPages(output, [
        ...items,
        ['/news', 'Nachrichtenübersicht'],
        ['/generator-fixture', 'Consumer page'],
        ['/live-window', 'Live window']
      ]);
      await checkSharedAddressLanguage(ORIGIN, output);
      assert.equal(
        /<link[^>]+type="text\/markdown"[^>]+href="([^"]+)"/.exec(article)?.[1],
        translatedMarkdown,
        `${CHECK}: ${strategy} RSS article Markdown alternate`
      );
      assert.equal(
        /\sdata-duxt-copy-page="([^"]*)"/.exec(article)?.[1],
        translatedMarkdown,
        `${CHECK}: ${strategy} RSS article reader actions`
      );
      assert.equal(
        readFileSync(join(output, translatedMarkdown), 'utf8'),
        'Das erste Ereignis.',
        `${CHECK}: ${strategy} RSS article Markdown`
      );
    }
    if (strategy !== 'no_prefix') {
      await checkHydratedPages(output, [['/de-DE/live-window', 'Live window']]);
      assert.equal(
        windowAddress(output, '/de-DE/live-window'),
        `${ORIGIN}/de-DE/guide/install/`,
        `${CHECK}: ${strategy} live window names the configured URL`
      );
    }
    if (strategy === 'prefix_except_default') {
      assert.equal(
        windowAddress(output, '/'),
        `${ORIGIN}/guide/install/`,
        `${CHECK}: ${strategy} live window on the start page`
      );
      await checkHydratedPages(
        output,
        [['/', 'Live window', '/en-US/']],
        'en-US'
      );
      await checkPrefixedLanguage(ORIGIN, output);
      rmSync(join(site, 'app/pages/index.vue'));
    }
  }
  cpSync(join(site, 'app/fixture-config.ts'), join(site, 'app/app.config.ts'));

  for (const [name, strategy, trailingSlash, parts] of [
    ['split', 'no_prefix', false, 1],
    ['split_slash', 'no_prefix', true, 2],
    ['split_prefix', 'prefix', false, 2]
  ] as const) {
    if (part && part !== name) continue;
    const setting = `with \`${strategy}\`, ${trailingSlash ? 'with' : 'without'} trailing slashes`;
    const icons = name === 'split' ? writeIconPage(site) : '';
    config(
      `, nitro: { preset: 'static' }${icons}`,
      strategy,
      layers,
      trailingSlash
    );
    // A link in the other spelling than the one the site sets.
    const rawLink = join(site, 'app/pages/raw-link.vue');
    if (name === 'split')
      writeFileSync(
        rawLink,
        `<template><div><h1>Raw link</h1><a href="/guide/install/">Install</a></div></template>\n`
      );
    const output = join(site, '.output');
    const pages = () =>
      files(join(output, 'public'))
        .filter((url) => !url.startsWith('/_nuxt/'))
        .toSorted();
    // Only the spelling with the slash marks the page's own menu entry.
    const checkSpelling = (build: string) => {
      if (trailingSlash)
        assert.match(
          readFileSync(join(output, 'public/guide/install/index.html'), 'utf8'),
          /router-link-exact-active/,
          `${CHECK}: ${build} did not keep /guide/install/ as rendered with its slash.`
        );
    };
    const generated = nuxt(['generate']);
    assert.ok(
      generated.ok,
      `${CHECK}: \`nuxt generate\` failed ${setting} (exit ${generated.status}).\n${generated.outputTail}`
    );
    const ordinary = pages();
    const feed = strategy === 'prefix' ? PREFIXED_FEED : GERMAN_FEED;
    for (const path of Object.keys(feed))
      for (const file of [`${path}/index.html`, `${path}.md`])
        assert.ok(
          ordinary.includes(file),
          `${CHECK}: the ordinary export has no ${file}`
        );
    if (strategy === 'prefix') {
      assert.ok(
        ordinary.includes('/en-GB/index.html'),
        `${CHECK}: the ordinary export has no /en-GB/index.html`
      );
      assert.ok(
        !ordinary.includes('/index.html'),
        `${CHECK}: the ordinary export has a start page at the root ${setting}.`
      );
    }
    checkSpelling('`nuxt generate`');
    rmSync(output, { recursive: true });

    const plan = join(site, '.data', name, 'plan');
    const shards = join(site, '.data', name, 'shards');
    mkdirSync(shards, { recursive: true });
    const prerender = (...args: string[]) =>
      consumer.run(
        process.execPath,
        [
          join(site, 'node_modules', consumer.layer, 'bin/duxt.mjs'),
          'prerender',
          ...args,
          '--plan',
          plan
        ],
        site,
        env
      );
    prerender('inventory', '--parts', String(parts));
    for (let shard = 1; shard <= parts; shard++)
      prerender(
        'render',
        '--shard',
        `${shard}/${parts}`,
        '--output',
        join(shards, String(shard))
      );
    prerender('assemble', '--shards', shards, '--output', output);
    assert.deepEqual(
      pages(),
      ordinary,
      `${CHECK}: the split prerender writes other public files than \`nuxt generate\` ${setting}.`
    );
    checkSpelling('the split prerender');
    if (icons) await checkIcons(CHECK, join(output, 'public'), ORIGIN);
    removeIconPage(site);
    rmSync(rawLink, { force: true });
    console.log(
      `${CHECK}: the split prerender writes the ${ordinary.length} public files of the ordinary export ${setting}.`
    );
  }

  // A static export needs the public URL its three root files are written
  // against. Without one the routes fail and name the setting: Nuxt's default
  // fails the build on that, and a site's explicit `false` is respected.
  // Without the sitemap, which refuses such an export on its own account and
  // would hide whether the layer does.
  if (!part || part === 'unconfigured') {
    config(', sitemap: { enabled: false }');
    const unconfigured = nuxt(['generate'], {});
    assert.ok(
      !unconfigured.ok,
      `${CHECK}: \`nuxt generate\` without a site URL has to fail.\n${unconfigured.outputTail}`
    );
    for (const expected of [...ROOT_FILES, 'i18n.baseUrl', 'NUXT_SITE_URL'])
      assert.ok(
        unconfigured.output.includes(expected),
        `${CHECK}: the failed export does not name ${expected}.\n${unconfigured.outputTail}`
      );
  }
  if (!part || part === 'tolerated') {
    config(
      ", sitemap: { enabled: false }, nitro: { prerender: { failOnError: false, routes: ['/en-GB/live-window'] } }"
    );
    const tolerated = nuxt(['generate'], {});
    assert.ok(
      tolerated.ok,
      `${CHECK}: with \`failOnError: false\` the site decides, and the build has to pass.\n${tolerated.outputTail}`
    );
    assert.ok(
      tolerated.output.includes('NUXT_SITE_URL'),
      `${CHECK}: the tolerated failure still has to name the setting.\n${tolerated.outputTail}`
    );
    for (const url of ROOT_FILES)
      assert.ok(
        !existsSync(join(site, '.output/public', url)),
        `${CHECK}: ${url} was written without a public URL to write into it.`
      );
    const output = join(site, '.output/public');
    assert.equal(
      windowAddress(output, '/en-GB/live-window'),
      '/en-GB/guide/install/',
      `${CHECK}: without a public URL the live window prints the path alone`
    );
    await checkHydratedPages(output, [['/en-GB/live-window', 'Live window']]);
  }
  if (!part || part === 'compare') {
    const wikiLayer = fileURLToPath(
      new URL('../../duxt-wiki', import.meta.url)
    );
    config(
      String.raw`, nitro: { prerender: { routes: ['/en-GB/wiki', '/de-DE/wiki'], ignore: [/\/wanted\/?$/] } }`,
      'prefix',
      [wikiLayer]
    );
    writeFileSync(
      join(site, 'app/app.config.ts'),
      `import fixture from './fixture-config';
export default { duxt: { ...fixture.duxt, sources: [
  ...fixture.duxt.sources, { path: 'wiki', slug: 'wiki', pageType: 'article', history: false, locales: ['en-GB', 'de-DE'] }
] } };
`
    );
    const generated = nuxt(['generate']);
    assert.ok(
      generated.ok,
      `${CHECK}: \`nuxt generate\` failed (exit ${generated.status}).\n${generated.outputTail}`
    );
    renameSync(join(site, '.output/public'), exported);

    for (const [wiki, slug, title, member] of [
      ['/en-GB/wiki', 'fieldwork', 'Fieldwork', '/en-GB/wiki'],
      ['/de-DE/wiki', 'fieldwork', 'Fieldwork', '/de-DE/wiki'],
      ['/en-GB/wiki', 'field-work', 'Field-Work', '/en-GB/wiki/bay'],
      ['/de-DE/wiki', 'field-work', 'Field Work', '/de-DE/wiki/log']
    ] as const) {
      const category = `${wiki}/category/${slug}`;
      assert.ok(isFile(`${wiki}/index.html`), `${wiki} was exported`);
      assert.ok(isFile(`${category}/index.html`), `${category} was exported`);
      const html = readFileSync(join(exported, category, 'index.html'), 'utf8');
      const doc = JSDOM.fragment(html);
      assert.equal(doc.querySelector('h1')?.textContent?.trim(), title);
      assert.ok(
        doc.querySelector(
          `[data-wiki-category] a:is([href="${member}"], [href="${member}/"])`
        ),
        `${category} links back to ${member}`
      );
    }

    for (const [from, to] of SECTION_REDIRECTS) {
      const html = readFileSync(join(exported, from, 'index.html'), 'utf8');
      assert.match(
        html,
        /http-equiv=["']?refresh/,
        `${CHECK}: ${from} redirects on a file host`
      );
      assert.ok(
        html.includes(`url=${to}`),
        `${CHECK}: ${from} points to ${to}`
      );
      assert.deepEqual(headMeta(html, 'generator'), []);
      assert.ok(isFile(`${to}/index.html`), `${CHECK}: ${to} was exported`);
    }
    const suffix = '?from=nav&tag=one&tag=two#setup';
    await checkHydratedPages(exported, [
      [`/en-GB/guide${suffix}`, 'Install', `/en-GB/guide/install${suffix}`]
    ]);
    const translatedGuide = readFileSync(
      join(exported, 'de-DE/guide/index.html'),
      'utf8'
    );
    assert.equal(headingText(translatedGuide), 'Deutsches Handbuch');
    const written = files(exported);
    assert.deepEqual(
      written.filter((url) => url.endsWith('.md')).toSorted(),
      MARKDOWN.toSorted(),
      `${CHECK}: the export holds other Markdown files than the fixture's pages serve.`
    );
    for (const url of ROOT_FILES)
      assert.ok(isFile(url), `${CHECK}: the export has no ${url}.`);
    for (const url of ['/health', '/health/ready']) {
      for (const path of [url, `${url}.html`, `${url}/index.html`])
        assert.equal(isFile(path), false, `${CHECK}: the export wrote ${path}`);
    }

    const built = nuxt(['build']);
    assert.ok(
      built.ok,
      `${CHECK}: \`nuxt build\` failed (exit ${built.status}).\n${built.outputTail}`
    );
    const server = await serve();
    try {
      const health = await server.get('/health');
      assert.equal(health.status, 200);
      assert.equal(health.headers.get('cache-control'), 'no-store');
      assert.equal(await health.text(), 'OK');
      for (const url of [...ROOT_FILES, ...MARKDOWN]) {
        const response = await server.get(url);
        assert.equal(
          response.status,
          200,
          `${CHECK}: the server answers ${url}`
        );
        assert.ok(
          !response.headers.get('content-type')?.includes('html'),
          `${CHECK}: the server answers ${url} with a page, not with the file.`
        );
        assert.equal(
          readFileSync(join(exported, url), 'utf8'),
          await response.text(),
          `${CHECK}: ${url} differs between the export and the server.`
        );
      }
      // The server is asked too, so the list above cannot agree with the export
      // only because both left the same page out.
      for (const url of [
        '/en-GB/guide/pending.md',
        '/en-GB/guide/.navigation.md',
        ...EMPTY_PAGES.map((page) => `${page}.md`)
      ]) {
        const response = await server.get(url);
        assert.ok(
          response.status === 404 ||
            response.headers.get('content-type')?.includes('html'),
          `${CHECK}: the server serves Markdown at ${url}, and the export has none.`
        );
      }
    } finally {
      await server.stop();
    }

    assert.equal(
      readFileSync(join(exported, '/en-GB/v1/guide/install.md'), 'utf8'),
      'Install the older version.',
      `${CHECK}: the older version's page`
    );
    assert.equal(
      readFileSync(join(exported, '/de-DE/guide/english-only.md'), 'utf8'),
      'Only written in English.',
      `${CHECK}: the locale fallback`
    );
    assert.equal(
      readFileSync(join(exported, '/de-DE/guide/install.md'), 'utf8'),
      'Die aktuelle Version installieren.',
      `${CHECK}: the translated page`
    );

    // The reader actions expose their target in the exported HTML even though
    // their menu links are rendered only after the menu opens.
    const advertised = new Map<string, string>();
    for (const page of written.filter((url) => url.endsWith('.html'))) {
      const html = readFileSync(join(exported, page), 'utf8');
      for (const [, href] of html.matchAll(/\shref="([^"]+)"/g)) {
        const path = sitePath(href!);
        if (path && machineFile(path) && !advertised.has(path))
          advertised.set(path, page);
      }
      for (const [, href] of html.matchAll(
        /\sdata-duxt-copy-page="([^"]*)"/g
      )) {
        const path = sitePath(href!);
        assert.ok(
          path?.endsWith('.md'),
          `${CHECK}: ${page} has no Markdown reader target.`
        );
        advertised.set(path!, page);
      }
    }
    for (const page of ['/en-GB/guide/install', '/de-DE/guide/install']) {
      const install = readFileSync(join(exported, page, 'index.html'), 'utf8');
      const alternate =
        /<link[^>]+type="text\/markdown"[^>]+href="([^"]+)"/.exec(install)?.[1];
      const readerTarget = /\sdata-duxt-copy-page="([^"]*)"/.exec(install)?.[1];
      assert.equal(
        alternate,
        `${page}.md`,
        `${CHECK}: ${page} Markdown alternate`
      );
      assert.equal(
        readerTarget,
        `${page}.md`,
        `${CHECK}: ${page} reader actions`
      );
      for (const url of ['/llms.txt', '/rss.xml'])
        assert.ok(
          install.includes(`href="${url}"`),
          `${CHECK}: ${page} links ${url}`
        );
    }

    // The Markdown URLs `llms.txt` lists, and where the feed points.
    const index = readFileSync(join(exported, '/llms.txt'), 'utf8');
    const listed = [...index.matchAll(/\]\(([^)\s]+)\)/g)].map(
      (match) => match[1]!
    );
    for (const page of EMPTY_PAGES) {
      const html = readFileSync(join(exported, page, 'index.html'), 'utf8');
      assert.deepEqual(
        {
          alternate: /<link[^>]+type="text\/markdown"/.test(html),
          readerActions: html.includes('data-duxt-copy-page'),
          indexed: listed.includes(`${ORIGIN}${page}.md`)
        },
        { alternate: false, readerActions: false, indexed: false },
        `${CHECK}: ${page} serves HTML without a Markdown file to advertise.`
      );
    }
    assert.ok(
      listed.length >= 8 && listed.every((url) => url.startsWith(`${ORIGIN}/`)),
      `${CHECK}: llms.txt lists its pages under ${ORIGIN}.\n${index}`
    );
    for (const url of listed) advertised.set(sitePath(url)!, '/llms.txt');

    checkFeed(exported, 'prefix', PREFIXED_FEED);
    advertised.set('/rss.xml', '/rss.xml');

    for (const url of ['/llms.txt', '/rss.xml'])
      assert.ok(
        advertised.has(url),
        `${CHECK}: no exported page links ${url}.`
      );
    for (const [path, from] of advertised)
      assert.ok(
        isFile(decodeURI(path)),
        `${CHECK}: ${from} links ${path}, and the export has no such file.`
      );

    console.log(
      `${CHECK}: a static export of a site extending the packed ${consumer.layer} ` +
        `(${consumer.tarball}) holds llms.txt, llms-full.txt, rss.xml and ` +
        `${MARKDOWN.length} Markdown files as the server answers them, ` +
        `${advertised.size} advertised links resolve to files, RSS permalinks ` +
        'resolve.'
    );
  }
  assert.ok(
    !part ||
      [
        'node',
        'no_prefix',
        'split',
        'split_slash',
        'split_prefix',
        'prefix_except_default',
        'prefix_and_default',
        'unconfigured',
        'tolerated',
        'compare'
      ].includes(part),
    'Unknown export part'
  );
} finally {
  consumer.remove();
}
