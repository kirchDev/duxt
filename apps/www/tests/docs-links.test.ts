import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';
import {
  linkWarnings,
  walk,
  type PageRecord,
  type SourceRecord
} from '../../../packages/duxt/build/cli/validate-report';
import {
  isEnglishOnly,
  readDocs,
  TRANSLATED,
  type Docs
} from '../scripts/docs-translations';

const require = createRequire(
  new URL('../../../packages/duxt/package.json', import.meta.url)
);
const contentRequire = createRequire(require.resolve('@nuxt/content'));
const load = (path: string) => import(pathToFileURL(path).href);
const { parseMarkdown } = await load(
  join(dirname(contentRequire.resolve('@nuxtjs/mdc')), 'runtime/index.js')
);
const { fromHast } = await load(contentRequire.resolve('minimark/hast'));

const servedAt = (original: string) =>
  `/${original.replace(/\.md$/, '')}`
    .replace(/\/\d+\./g, '/')
    .replace(/\/index$/, '') || '/';

/**
 * The links of `docs/` that lead nowhere, by the layer's own rule.
 *
 * A page written in English only opens in every other language too. There its
 * links lead to translated pages, whose headings have other ids, so the page is
 * checked once per language. `check:links` would find the same link, but it
 * reads the finished site, and only the deploy builds all of it.
 */
async function brokenLinks(docs: Docs) {
  const sources: SourceRecord[] = [
    { collection: 'en', prefix: '', locale: 'en-GB', isDefaultLocale: true },
    ...TRANSLATED.map((locale) => ({ collection: locale, prefix: '', locale }))
  ];
  const pages: PageRecord[] = [];
  for (const [file, markdown] of Object.entries(docs)) {
    if (!file.endsWith('.md') || file.includes('_partials/')) continue;
    const locale = TRANSLATED.find((name) => file.startsWith(`${name}/`));
    const original = locale ? file.slice(locale.length + 1) : file;
    const found = {
      anchors: new Set<string>(),
      links: [] as { href: string }[],
      commands: [] as string[],
      untitled: [] as string[]
    };
    // A parser of its own: a shared one numbers equal headings across files.
    const { body } = await parseMarkdown(markdown, { highlight: false });
    walk(fromHast(body), found);
    // `~/` leaves the docs for the website, whose pages are not read here.
    found.links = found.links.filter(({ href }) => !href.startsWith('~/'));
    const own = locale ?? 'en';
    const served = isEnglishOnly(file) ? [own, ...TRANSLATED] : [own];
    for (const collection of served)
      pages.push({
        collection,
        path: servedAt(original),
        file: `docs/${file}${collection === own ? '' : ` in ${collection}`}`,
        ...found
      });
  }
  return linkWarnings(sources, pages);
}

test('every link of docs/ leads to a page and a heading in each language', async () => {
  expect(await brokenLinks(readDocs())).toEqual([]);
});

test('a link without a target is reported in the language it breaks in', async () => {
  expect(
    await brokenLinks({
      '1.guide.md': '## Set it up',
      'de/1.guide.md': '## Größe einrichten',
      'de/2.page.md': '[Heading](/guide#set-it-up) [page](/guides)',
      '11.contributing/1.page.md': '[Heading](/guide#set-it-up)'
    })
  ).toEqual([
    '"docs/de/2.page.md" links to "/guide#set-it-up", but that page has no "set-it-up" heading.',
    '"docs/de/2.page.md" links to "/guides", which no page serves.',
    '"docs/11.contributing/1.page.md in de" links to "/guide#set-it-up", but that page has no "set-it-up" heading.'
  ]);
});

test('a link with a target passes', async () => {
  expect(
    await brokenLinks({
      'index.md': '[Guide](/guide) [demo](~/demo) [web](https://duxt.app/#x)',
      '1.guide.md': '## Set it up\n\n[Here](#set-it-up) [home](/)',
      '2.page.md': '## Set it up\n\n[Here](#set-it-up)',
      'de/1.guide.md':
        '## Größe einrichten\n\n## 配置\n\n[Hier](#größe-einrichten)',
      'de/2.page.md':
        '[a](/guide#gr%C3%B6%C3%9Fe-einrichten) [b](/guide#配置) [c](/guide#%E9%85%8D%E7%BD%AE)',
      // The guide has no Spanish translation and opens in English.
      'es/2.page.md': '[Guía](/guide#set-it-up)'
    })
  ).toEqual([]);
});
