#!/usr/bin/env node
import { WIKI_ROUTES } from './wiki-fixture.ts';

/**
 * Reads the SEO tags off the BUILT pages and fails the build over the ones the
 * theme promises.
 *
 * Every rule here was, until this file existed, a comment claiming something no
 * test could see. That matters more for SEO than for most things, because none
 * of it is visible: a canonical pointing at the wrong version of a page, a
 * missing `noindex` on an old one, an `hreflang` set that names a locale the
 * site does not serve — each is invisible in the browser, silent in the build,
 * and wrong for months.
 *
 * WHY THE SITE IS SERVED WITH AN ORIGIN IT DOES NOT HAVE. Half of this only
 * exists when the site knows where it is served from: `hreflang` is invalid
 * relative, and a canonical without an origin cannot be checked for one. `www`
 * states no domain, deliberately — it is a development site, and a made-up
 * domain in a committed config is a made-up domain a consumer would copy. So
 * the check hands the built server its own address instead, through the two
 * environment variables the modules already read, and the assertions run
 * against that.
 *
 * Run after `build:app`, beside `check:a11y`, for the same reason: what it
 * reads is the rendered HTML, which is the only place these tags exist.
 */

import { JSDOM } from 'jsdom';
import { fileURLToPath } from 'node:url';
import { checkStaticSeo } from './static-seo.ts';
import { startBuiltServer } from './built-server.ts';

const PORT = Number(process.env.SEO_CHECK_PORT ?? 3124);
const DEMO_PORT = Number(process.env.SEO_DEMO_PORT ?? 3134);
const DEMO_ORIGIN = `http://127.0.0.1:${DEMO_PORT}`;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const TIMEOUT = Number(process.env.SEO_CHECK_TIMEOUT_MS ?? 30_000);

/**
 * The locales `www` serves, in the order i18n lists them, and the one served
 * without a prefix.
 *
 * Written out rather than imported: the layer's config is a `.ts` module Nuxt
 * compiles, and reading it from a plain node script means loading Nuxt. If a
 * locale is added, this list is the second place to say so — and the check
 * fails loudly rather than silently skipping the new one.
 */
const LOCALES = ['en-GB', 'en-US', 'de-DE', 'es-ES', 'fr-FR', 'pt-PT', 'pt-BR'];

/** A page of each kind, as `check:a11y` picks them, plus one translation. */
const PAGES = {
  landing: '/',
  doc: '/getting-started/installation',
  translated: '/de-DE/getting-started/installation',
  missing: '/does-not-exist'
};

async function main() {
  if (
    !Number.isInteger(PORT) ||
    PORT < 1 ||
    PORT > 65535 ||
    !Number.isInteger(TIMEOUT) ||
    TIMEOUT < 1 ||
    TIMEOUT > 120_000
  ) {
    throw new Error(
      'SEO_CHECK_PORT must be 1..65535 and SEO_CHECK_TIMEOUT_MS must be 1..120000'
    );
  }
  const artefacts = checkStaticSeo(
    fileURLToPath(new URL('../.output/public', import.meta.url)),
    'https://duxt.app'
  );
  if (artefacts.failures.length) throw new Error(artefacts.failures.join('\n'));
  const server = startBuiltServer({
    port: PORT,
    origin: ORIGIN,
    timeout: TIMEOUT,
    env: {
      // The two names the modules read for the same fact: i18n's for the
      // alternate links and duxt's own `absolute()`, site config's for
      // every Nuxt SEO module.
      NUXT_PUBLIC_I18N_BASE_URL: ORIGIN,
      NUXT_SITE_URL: ORIGIN
    }
  });

  const demo = startBuiltServer({
    port: DEMO_PORT,
    origin: DEMO_ORIGIN,
    app: 'demo',
    timeout: TIMEOUT,
    env: { NUXT_PUBLIC_I18N_BASE_URL: DEMO_ORIGIN, NUXT_SITE_URL: DEMO_ORIGIN }
  });

  try {
    const failures = await Promise.race([
      server.exited,
      demo.exited,
      (async () => {
        await Promise.all([server.ready(), demo.ready()]);
        return [
          ...(await checkCanonicals()),
          ...(await checkAlternates()),
          ...(await checkMachineReadableLinks()),
          ...(await checkRobots()),
          ...(await checkSourceLanguage()),
          ...(await checkRemovedVersionPages()),
          ...(await checkSocial()),
          ...(await checkSchemaOrg()),
          ...(await checkWikiSeo()),
          ...(await checkEditions())
        ];
      })()
    ]);

    if (failures.length) {
      console.error(`\nSEO check failed:\n  - ${failures.join('\n  - ')}\n`);
      process.exitCode = 1;
      return;
    }

    console.log(
      `SEO check passed over ${Object.keys(PAGES).length} pages ` +
        `(canonical, hreflang, robots, Open Graph, schema.org).`
    );
  } catch (error) {
    console.error(`\nSEO check could not run: ${String(error)}`);
    if (server.stderr().trim()) console.error(server.stderr().trim());
    process.exitCode = 1;
  } finally {
    await Promise.all([server.stop(), demo.stop()]);
    // A broken socket can reject fetch before Node emits the child's exit.
    if (server.child.exitCode !== null && server.child.exitCode !== 0) {
      console.error(
        `server exited prematurely (code ${server.child.exitCode})`
      );
    }
  }
}

async function head(route: string, origin = ORIGIN) {
  const requested = `${origin}${route}`;
  const signal = AbortSignal.timeout(TIMEOUT);
  let response: Response | undefined;
  let html: string;
  try {
    response = await fetch(requested, {
      redirect: 'manual',
      signal,
      // Nitro needs this to render its error route as HTML instead of JSON.
      headers: { accept: 'text/html' }
    });
    html = await response.text();
  } catch (error) {
    throw new Error(
      `response ${signal.aborted ? `timed out after ${TIMEOUT}ms` : 'failed'}: ` +
        `requested ${requested}; final ${response?.url ?? '(not received)'}; ` +
        `HTTP ${response?.status ?? '(not received)'}; ` +
        `content-type ${response?.headers.get('content-type') ?? '(not received)'}; ${String(error)}`
    );
  }
  const contentType = response.headers.get('content-type') ?? '(missing)';
  const expected =
    route === PAGES.missing ? response.status === 404 : response.ok;
  if (!expected || !/^text\/html(?:;|$)/i.test(contentType)) {
    const headMarkup =
      html.match(/<head\b[^>]*>[\s\S]*?<\/head>/i)?.[0] ?? html;
    throw new Error(
      `invalid HTML response: requested ${requested}; final ${response.url}; ` +
        `HTTP ${response.status}; content-type ${contentType}; ` +
        `expected ${route === PAGES.missing ? '404' : '2xx'} HTML` +
        (response.headers.has('location')
          ? `; location ${response.headers.get('location')}`
          : '') +
        `; head ${headMarkup.slice(0, 2000)}`
    );
  }

  const { window } = new JSDOM(html, {
    url: `${origin}${route}`
  });

  return window.document;
}

function meta(document: Document, name: string) {
  return (
    document
      .querySelector(`meta[property="${name}"]`)
      ?.getAttribute('content') ??
    document.querySelector(`meta[name="${name}"]`)?.getAttribute('content') ??
    undefined
  );
}

/**
 * ONE canonical per page, absolute, and spelled as the route is.
 *
 * The count is the point: nuxt-seo-utils writes one of its own, and the version
 * rules in `[...slug].vue` write the one that has to win. Two shipping together
 * is the failure this cannot be allowed to have — a crawler picking either is a
 * crawler picking at random.
 */
async function checkCanonicals() {
  const failures: string[] = [];

  for (const [kind, route] of Object.entries(PAGES)) {
    if (kind === 'missing') continue;

    const document = await head(route);
    const links = [...document.querySelectorAll('link[rel="canonical"]')];

    if (links.length !== 1) {
      failures.push(
        `${route}: expected exactly one canonical, found ${links.length}`
      );
      continue;
    }

    const href = links[0]?.getAttribute('href') ?? '';

    if (!href.startsWith(ORIGIN)) {
      failures.push(`${route}: canonical is not absolute against the site url`);
    }

    // `canonicalLowercase: false` in nuxt.config, asserted: a locale prefix is
    // case-sensitive, and lowercasing it points every translated page at a URL
    // that does not exist.
    if (kind === 'translated' && !href.includes('/de-DE/')) {
      failures.push(
        `${route}: canonical lost the locale's case — got ${href || '(empty)'}`
      );
    }
  }

  return failures;
}

/**
 * The alternate links name every locale the site serves, both ways, plus
 * `x-default`.
 *
 * A partial set is worse than none: it tells a search engine these three pages
 * are translations of one another and leaves the fourth looking like a
 * duplicate of whichever it matched first.
 */
async function checkAlternates() {
  const failures: string[] = [];

  for (const route of [PAGES.doc, PAGES.translated]) {
    const document = await head(route);
    const found = new Set(
      [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map(
        (link) => link.getAttribute('hreflang') ?? ''
      )
    );

    for (const locale of LOCALES) {
      if (!found.has(locale)) {
        failures.push(`${route}: no hreflang for ${locale}`);
      }
    }

    if (!found.has('x-default')) {
      failures.push(
        `${route}: no x-default, so no locale is named as the fallback`
      );
    }
  }

  return failures;
}

/** Every documentation page advertises its source Markdown and site index. */
async function checkMachineReadableLinks() {
  const failures: string[] = [];

  for (const route of [PAGES.doc, PAGES.translated, '/v1.x/openapi']) {
    const document = await head(
      route,
      route.endsWith('/openapi') ? DEMO_ORIGIN : ORIGIN
    );
    const markdown = document.querySelector(
      'link[rel="alternate"][type="text/markdown"]'
    );
    if (markdown?.getAttribute('href') !== `${route}.md`) {
      failures.push(`${route}: no Markdown alternate for its public URL`);
    }
    const index = document.querySelector('link[rel="describedby"]');
    if (index?.getAttribute('href') !== '/llms.txt') {
      failures.push(`${route}: no llms.txt describedby link`);
    }
  }

  return failures;
}

/** What must not be indexed, is not. */
async function checkRobots() {
  const failures: string[] = [];

  const missing = meta(await head(PAGES.missing), 'robots');
  if (!missing?.includes('noindex')) {
    failures.push(
      `${PAGES.missing}: the error page is indexable (robots: ${missing ?? 'unset'})`
    );
  }

  // The mirror of it: an ordinary page in the default locale must NOT carry
  // noindex, or the rule above would pass a site nobody can find at all.
  const doc = meta(await head(PAGES.doc), 'robots');
  if (doc?.includes('noindex')) {
    failures.push(`${PAGES.doc}: an ordinary page carries noindex`);
  }

  return failures;
}

/** The demo deliberately omits locales: its original is still English. */
async function checkSourceLanguage() {
  const failures: string[] = [];
  for (const [route, fallback, noindex] of [
    ['/docs', false, false],
    ['/en-US/docs', false, false],
    ['/de-DE/docs', true, true],
    ['/openapi', false, false],
    ['/de-DE/openapi', true, true],
    ['/v1.x/openapi', false, true]
  ] as const) {
    const document = await head(route, DEMO_ORIGIN);
    const title = route.endsWith('/openapi') ? 'Harbour' : 'Overview';
    if (document.querySelector('h1')?.textContent?.trim() !== title) {
      failures.push(`${route}: expected the demo page to render`);
    }
    const banner = [...document.querySelectorAll('[role="status"]')].some(
      (notice) => notice.textContent?.includes('English (UK)')
    );
    if (Boolean(banner) !== fallback) {
      failures.push(`${route}: unexpected translation-fallback banner state`);
    }
    if (Boolean(meta(document, 'robots')?.includes('noindex')) !== noindex) {
      failures.push(`${route}: unexpected robots indexing state`);
    }
  }
  return failures;
}

/** Removed historical API paths must link to a real preferred overview. */
async function checkRemovedVersionPages() {
  const failures: string[] = [];
  for (const route of [
    '/v1.x/openapi/shipments',
    '/v1.x/openapi/shipments/createshipment',
    '/v1.x/openapi/shipments/listshipments'
  ]) {
    const document = await head(route, DEMO_ORIGIN);
    const canonical = document
      .querySelector('link[rel="canonical"]')
      ?.getAttribute('href');
    if (canonical !== `${DEMO_ORIGIN}/openapi`)
      failures.push(
        `${route}: removed page canonical did not fall back to the preferred overview: ${canonical}`
      );
    if (document.querySelector('a[href^="/openapi/shipments"]'))
      failures.push(
        `${route}: lifecycle banner still links to a missing endpoint`
      );
  }
  return failures;
}

/**
 * The tags a share card is built from — including the two this layer never
 * writes by hand, because nuxt-seo-utils derives them from the title and
 * description.
 */
async function checkSocial() {
  const failures: string[] = [];

  for (const route of [PAGES.landing, PAGES.doc]) {
    const document = await head(route);

    for (const tag of ['og:title', 'og:description', 'og:image']) {
      if (!meta(document, tag)) failures.push(`${route}: no ${tag}`);
    }

    const image = meta(document, 'og:image');
    if (
      image &&
      route === PAGES.doc &&
      process.env.GITHUB_ACTIONS === 'true' &&
      process.env.DUXT_DOCS_RELEASES === 'few'
    ) {
      // The dev PR build leaves share images to the Node renderer.
      const { pathname, search } = new URL(image, ORIGIN);
      const response = await fetch(`${ORIGIN}${pathname}${search}`, {
        signal: AbortSignal.timeout(TIMEOUT)
      });
      if (
        !response.ok ||
        !response.headers.get('content-type')?.startsWith('image/')
      )
        failures.push(
          `${route}: share image returned ${response.status} instead of an image`
        );
      await response.body?.cancel();
    }

    const locale = meta(document, 'og:locale');
    if (!locale) {
      failures.push(`${route}: no og:locale`);
    } else if (locale.includes('-')) {
      failures.push(
        `${route}: og:locale is ${locale}; Open Graph spells it with an underscore`
      );
    }
  }

  // The default locale's page names the others as alternates, which is what
  // makes a share card come back in the reader's language.
  const alternates = [
    ...(await head(PAGES.doc)).querySelectorAll(
      'meta[property="og:locale:alternate"]'
    )
  ].length;

  if (alternates !== LOCALES.length - 1) {
    failures.push(
      `${PAGES.doc}: ${alternates} og:locale:alternate tags for ` +
        `${LOCALES.length - 1} other locales`
    );
  }

  return failures;
}

/**
 * One graph per page, and the nodes each kind of page owes.
 *
 * The count matters here too: the hand-written `@graph` this replaced lived in
 * the page, and a second script tag would mean the two are both still shipping
 * — the same silent duplication as the canonical.
 */
async function checkSchemaOrg() {
  const failures: string[] = [];

  const expected: Record<string, string[]> = {
    [PAGES.landing]: ['WebSite'],
    [PAGES.doc]: ['WebSite', 'TechArticle', 'BreadcrumbList']
  };

  for (const [route, types] of Object.entries(expected)) {
    const document = await head(route);
    const scripts = [
      ...document.querySelectorAll('script[type="application/ld+json"]')
    ];

    if (scripts.length !== 1) {
      failures.push(
        `${route}: expected one ld+json graph, found ${scripts.length}`
      );
      continue;
    }

    let graph: unknown;
    try {
      graph = JSON.parse(scripts[0]?.textContent ?? '');
    } catch (error) {
      failures.push(`${route}: the ld+json does not parse — ${String(error)}`);
      continue;
    }

    const nodes = (graph as { '@graph'?: { '@type'?: unknown }[] })['@graph'];
    if (!Array.isArray(nodes)) {
      failures.push(`${route}: the ld+json has no @graph`);
      continue;
    }

    const present = new Set(
      nodes.flatMap((node) =>
        Array.isArray(node['@type'])
          ? (node['@type'] as string[])
          : [String(node['@type'])]
      )
    );

    for (const type of types) {
      if (!present.has(type)) failures.push(`${route}: no ${type} node`);
    }
  }

  return failures;
}

await main();

async function checkWikiSeo() {
  const failures: string[] = [];
  for (const route of [
    ...WIKI_ROUTES,
    '/de-DE/wiki',
    '/de-DE/wiki/category/unpaged',
    '/de-DE/wiki/category/modes'
  ]) {
    const document = await head(route);
    const fallback = route.startsWith('/de-DE') && !route.endsWith('/modes');
    if (
      route === '/de-DE/wiki/category/modes' &&
      document.querySelector('h1')?.textContent?.trim() !== 'Spielmodi'
    )
      failures.push('translated category must load its own Markdown');
    const canonical = document.querySelectorAll('link[rel="canonical"]');
    const expected = `${ORIGIN}${route}`;
    if (
      route.endsWith('/unpaged') &&
      document.querySelector('link[rel="alternate"][type="text/markdown"]')
    )
      failures.push(
        `${route}: virtual category must not advertise absent Markdown`
      );
    if (
      canonical.length !== 1 ||
      canonical[0]?.getAttribute('href') !== expected
    )
      failures.push(`${route}: wiki canonical must be ${expected}`);
    if (!meta(document, 'og:title') || !meta(document, 'og:image'))
      failures.push(`${route}: wiki social metadata missing`);
    if (
      !document
        .querySelector('script[type="application/ld+json"]')
        ?.textContent?.includes('TechArticle')
    )
      failures.push(`${route}: wiki article structured data missing`);
    if (Boolean(meta(document, 'robots')?.includes('noindex')) !== fallback)
      failures.push(`${route}: wiki translation indexing state`);
    document.defaultView?.close();
  }
  return failures;
}

/**
 * Each edition is its own content (#198): the default version of EVERY
 * edition is in the sitemap and indexable, its canonical is its own, and an
 * older version's canonical stays inside its edition — never across to
 * another one. `noindex` stays a matter of versions within an edition.
 */
async function checkEditions(): Promise<string[]> {
  const failures: string[] = [];

  const response = await fetch(`${ORIGIN}/__sitemap__/en-GB.xml`, {
    signal: AbortSignal.timeout(TIMEOUT)
  });
  if (!response.ok)
    return [`sitemap: /__sitemap__/en-GB.xml answered HTTP ${response.status}`];
  const sitemap = await response.text();
  const listed = new Set(
    [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (match) => new URL(match[1]!).pathname.replace(/\/$/, '') || '/'
    )
  );
  for (const route of ['/php/install', '/go/install', '/rust/install'])
    if (!listed.has(route))
      failures.push(
        `sitemap: the default version of an edition is missing: ${route}`
      );
  for (const route of ['/go/v1/install', '/rust/0.x'])
    if (listed.has(route))
      failures.push(
        `sitemap: a non-default edition version is listed: ${route}`
      );

  for (const [route, canonical, noindex] of [
    ['/php/install', '/php/install', false],
    ['/go/install', '/go/install', false],
    ['/rust/install', '/rust/install', false],
    ['/go/v1/install', '/go/install', true]
  ] as const) {
    const document = await head(route);
    const href = document
      .querySelector('link[rel="canonical"]')
      ?.getAttribute('href');
    // The canonical carries the pinned production origin, not this server's.
    if (!href || new URL(href).pathname !== canonical)
      failures.push(
        `${route}: an edition page's canonical must be ${canonical}, got ${href ?? '(none)'}`
      );
    if (Boolean(meta(document, 'robots')?.includes('noindex')) !== noindex)
      failures.push(
        `${route}: ${noindex ? 'an older edition version must carry noindex' : "an edition's default version must be indexable"}`
      );
  }

  return failures;
}
