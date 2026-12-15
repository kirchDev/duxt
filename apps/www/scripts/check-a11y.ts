#!/usr/bin/env node
import { TERMINAL_LANDING, TERMINAL_ROUTE } from './terminal-fixture.ts';
import { COMPARISON_ROUTE } from './comparison-fixture.ts';
import { checkWikiFixtures, WIKI_ROUTES } from './wiki-fixture.ts';
import {
  checkDemoInfoboxScope,
  checkInfoboxFixtures,
  INFOBOX_ROUTES
} from './infobox-fixture.ts';
import { assertWikiDemo, WIKI_DEMO_SHOWCASE_ROUTES } from './wiki-demo.ts';

/**
 * Runs axe-core over a handful of rendered pages.
 *
 * Without it every accessibility fix in this theme decays at the next
 * redesign — the same reasoning as the link checker: a rule nobody enforces is
 * a rule that lasts until the next person moves a div. Five landmarks lost
 * their labels once already.
 *
 * WHAT THIS CAN AND CANNOT SEE. The pages are fetched from the built server and
 * parsed with jsdom, which has no layout engine. So the rules that need
 * geometry or computed colour — `color-contrast`, `target-size` — cannot run
 * here at all, and are reported as skipped rather than passed. What DOES run is
 * the structural half: landmarks and their labels, form and button names, image
 * alternatives, heading order, ARIA validity, the language of the document.
 * That is the half a redesign breaks.
 *
 * Driving a browser over every page would cover the rest, at a page load
 * apiece. `check:keyboard` does drive one — a browser already on the machine,
 * never a download — but only for the question no parse can ask at all: what a
 * key DOES. Moving axe here would buy the two rules above at that price, and
 * the contrast half of them is already answered once, by measurement, in
 * `tests/contrast.test.ts` and in the comment on `--muted-foreground` in
 * `duxt.css`, rather than on every build.
 *
 * Run after `build:app`, which is why it sits behind it in `check`.
 */

import assert from 'node:assert/strict';
import axe from 'axe-core';
import { JSDOM } from 'jsdom';
import { startBuiltServer } from './built-server.ts';

/**
 * One page of each KIND, not a crawl.
 *
 * The page shell is what this checks, and the shell differs by layout: the
 * landing page has no sidebar, a section root has no table of contents, a deep
 * page has everything, an embedded panel has an iframe, a generated section's
 * markup is a parser's output rather than a written page, and the 404 has its
 * own view.
 * Another page of a shape already here would add runtime and no coverage.
 *
 * WRITE THE ROUTES THE SITE ACTUALLY SERVES. Three of these carried a `/duxt/`
 * prefix and a `/workflows/v0.7.0` from a multi-source configuration `www` no
 * longer has, so they 404'd — and a 404 renders the error view, which passes.
 * The gate reported five pages while checking the same error page three times.
 * A route that moves must move here too; `curl -o /dev/null -w '%{http_code}'`
 * over this list against the built server is the whole check.
 */
const ROUTES = [
  '/',
  '/getting-started/installation',
  // The working tree's edition: the unprefixed pages are the downloaded
  // `main`, which may not have this structure yet.
  '/checkout/writing/components',
  // The one page with an iframe, so `frame-title` has something to judge.
  '/checkout/operations/devtools',
  // A GENERATED SECTION, which is a shape of its own: its pages are written by
  // a type's parser rather than by hand, so their heading order and their links
  // are the parser's output and nothing else here would check them. This one is
  // the changelog overview — a filter row of toggle buttons over a timeline,
  // and the only page here whose controls carry `aria-pressed`.
  '/releases',
  // One release, which is where the group components draw their own headings:
  // an `<h2>` a component renders is outside the outline Content builds, so
  // nothing but a rendered page can say whether the order still holds.
  '/releases/v0.1.0',
  // The video embeds, each a frame that needs a title.
  '/page-types/videos',
  // The same page with the placeholders of `@kirchdev/duxt-consent`.
  '/page-types/videos?fixture-consent',
  // Terminal sessions, in a page and in the landing page's windows.
  TERMINAL_ROUTE,
  TERMINAL_LANDING,
  '/page-types/tab-icons',
  // The select in front of the install command; duxt.app has a plain one.
  '/?fixture-landing=install',
  // A table drawn by a component, its row headers and buttons included.
  COMPARISON_ROUTE,
  // The actual three-level outline and footnote/backlink, rather than fenced examples.
  ...WIKI_ROUTES,
  ...INFOBOX_ROUTES,
  '/does-not-exist'
];

const PORT = 3123;
const demoPort = 3133;
const demoRoutes = [
  '/',
  '/changelog',
  '/changelog/v0.5.0',
  // The fixture changelog at the other granularity — one page, in the ordinary
  // docs layout. A type that names no layout for the options it was given is a
  // decision only a rendered page proves, and its headings run three levels
  // deep where the split pages run two.
  '/changelog-flat',
  // The OTHER shape a generated section has: a type that names a layout draws
  // its own page, so neither the docs header nor the docs sidebar is what is
  // being checked here — the reference layout and a parser's operation page
  // are, and nothing else on this list would catch a heading order or an
  // unlabelled control in either.
  '/openapi',
  '/openapi/consignments/listconsignments',
  // The SECOND type in that layout, and the reason it is worth a third entry
  // here rather than trusted to the two above: the request page draws the same
  // client from different props, and the overview draws two controls — a
  // download and an outbound link — that no other page on this list has.
  '/bruno',
  '/bruno/consignments/create-a-consignment',
  // THE ONLY PAGE THAT RENDERS AN IMAGE. Every `![…]` in the component
  // reference sits inside a fenced code block, so without this route the gate
  // never reaches `ProseImg` at all — and what it draws is a `<button>` around
  // an image with a decorative indicator inside it, which is precisely the
  // shape axe has an opinion about: the button's name, the image's
  // alternative, and whether the indicator is hidden from the tree.
  '/docs/images',
  '/docs/wiki-foundations',
  ...WIKI_DEMO_SHOWCASE_ROUTES
];

/** Rules jsdom cannot answer. Reported, never silently passed. */
const NEEDS_LAYOUT = new Set(['color-contrast', 'target-size']);

async function main() {
  const server = startBuiltServer({ port: PORT });
  const demo = startBuiltServer({ port: demoPort, app: 'demo' });

  try {
    await Promise.all([server.ready(), demo.ready()]);
    await checkWikiFixtures(`http://localhost:${PORT}`);
    await checkInfoboxFixtures(`http://localhost:${PORT}`);
    await checkDemoInfoboxScope(`http://localhost:${demoPort}`);

    const failures: string[] = [];

    for (const [route, port] of [
      ...ROUTES.map((path) => [path, PORT] as const),
      ...demoRoutes.map((path) => [path, demoPort] as const)
    ]) {
      failures.push(...(await check(route, port)));
    }

    if (failures.length) {
      console.error(
        `\nAccessibility check failed:\n  - ${failures.join('\n  - ')}\n`
      );
      process.exitCode = 1;
      return;
    }

    console.log(
      `Accessibility check passed over ${ROUTES.length + demoRoutes.length} pages ` +
        `(${[...NEEDS_LAYOUT].join(', ')} not run: no layout in jsdom).`
    );
  } catch (error) {
    console.error(`\nAccessibility check could not run: ${String(error)}`);
    if (server.stderr().trim()) console.error(server.stderr().trim());
    process.exitCode = 1;
  } finally {
    await Promise.all([server.stop(), demo.stop()]);
  }
}

async function check(route: string, port: number): Promise<string[]> {
  // Ask for HTML explicitly. Without the header Nitro answers an error route
  // with JSON, and the check then reports the 404 page as having no title and
  // no language — which it would, if it were the thing being served.
  const response = await fetch(`http://localhost:${port}${route}`, {
    headers: { accept: 'text/html' }
  });
  const html = await response.text();

  const dom = new JSDOM(html, {
    url: `http://localhost:${port}${route}`,
    pretendToBeVisual: true
  });

  const { window } = dom;
  if (port === demoPort) assertWikiDemo(window.document, route);

  if (route === '/docs/wiki-foundations') {
    const document = window.document;
    const outline = document.querySelector('nav[aria-label="On this page"]');
    assert.ok(outline, 'wiki fixture renders a table of contents');
    const nested = outline.querySelector(
      'ul > li > ul > li > ul > li > a[href="#source-detail"]'
    );
    assert.ok(
      nested,
      `h4 remains nested beneath h3 and h2 in the rendered outline: ${outline.outerHTML}`
    );
    assert.ok(
      document.getElementById('source-detail'),
      'outline target exists'
    );
    const citation = document.querySelector<HTMLAnchorElement>(
      'a[data-footnote-ref]'
    );
    const backlink = document.querySelector<HTMLAnchorElement>(
      'a[data-footnote-backref]'
    );
    assert.ok(
      citation,
      `wiki fixture renders a footnote citation: ${document.querySelector('.typeset')?.innerHTML}`
    );
    assert.ok(backlink, 'wiki fixture renders a footnote backlink');
    const note = document.getElementById(citation.hash.slice(1));
    assert.ok(
      note && note.contains(backlink),
      'citation points to its source note'
    );
    assert.equal(
      backlink.hash,
      `#${citation.id}`,
      'footnote links back to the citation'
    );
  }

  // axe reads globals rather than taking a document, so they are installed for
  // the length of one page and taken away again — two pages sharing a leaked
  // `window` is how a run starts reporting the previous page's markup.
  const globals = globalThis as Record<string, unknown>;
  const previous = {
    window: globals.window,
    document: globals.document,
    Node: globals.Node,
    Element: globals.Element,
    HTMLElement: globals.HTMLElement,
    NodeList: globals.NodeList,
    getComputedStyle: globals.getComputedStyle
  };

  Object.assign(globals, {
    window,
    document: window.document,
    Node: window.Node,
    Element: window.Element,
    HTMLElement: window.HTMLElement,
    NodeList: window.NodeList,
    getComputedStyle: window.getComputedStyle.bind(window)
  });

  try {
    const results = await axe.run(window.document.documentElement, {
      resultTypes: ['violations'],
      rules: Object.fromEntries(
        [...NEEDS_LAYOUT].map((rule) => [rule, { enabled: false }])
      )
    });

    return results.violations.map(
      (violation) =>
        `${route}: ${violation.id} — ${violation.help} ` +
        `(${violation.nodes.length} element${violation.nodes.length === 1 ? '' : 's'}; ` +
        `first: ${violation.nodes[0]?.target.join(' ')})`
    );
  } finally {
    Object.assign(globals, previous);
    window.close();
  }
}

await main();
