import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEPLOYMENT_ROUTES as demoRoutes } from '../../demo/scripts/check-routes';
import { expect, test } from 'vitest';
import {
  DEPLOYMENT_ROUTES,
  EXEMPT_HANDLERS,
  parseHandlerRoutes,
  verifyDeploymentRoutes,
  verifyHandlerCoverage,
  type DeploymentRoute
} from '../scripts/check-routes';

/**
 * The classification is data, so this is what keeps it honest.
 *
 * Two different things are asserted here and they are worth telling apart. The
 * first is that the table still answers the questions it exists to answer —
 * every route named, and none of them left with a blank where the delivery, the
 * D1 dependency or the fallback should be. The second is that the comparison
 * against the build artifact actually fails when the artifact disagrees; a
 * check that cannot go red is a comment with an exit code.
 */

/** The routes #70 requires an answer for, by their id in the table. */
const REQUIRED = [
  '/llms.txt',
  '/llms-full.txt',
  '/rss.xml',
  '/{page}.md',
  '/mcp',
  '/demo/**'
];

function route(id: string): DeploymentRoute {
  const found = DEPLOYMENT_ROUTES.find((entry) => entry.route === id);
  if (!found) throw new Error(`No classification for ${id}`);

  return found;
}

/** An artifact listing that matches the table, built from the table itself. */
function matchingArtifact(): string[] {
  return DEPLOYMENT_ROUTES.filter(
    (entry) => entry.delivery === 'asset'
  ).flatMap((entry) => entry.probes);
}

test('every route #70 names is classified', () => {
  for (const id of REQUIRED) expect(route(id).route).toBe(id);
});

test('every classification answers all four questions', () => {
  for (const entry of DEPLOYMENT_ROUTES) {
    // Whether the normal deployed request is an asset or the Worker.
    expect(['asset', 'worker']).toContain(entry.delivery);
    // Whether answering it reads D1 at request time.
    expect(typeof entry.d1).toBe('boolean');
    // How a request that was not prerendered is answered.
    expect(entry.fallback.length).toBeGreaterThan(0);
    // Why it lands where it lands.
    expect(entry.why.length).toBeGreaterThan(0);
    // And the probe that makes the claim checkable against the artifact.
    expect(entry.probes.length).toBeGreaterThan(0);
  }
});

test('a documentation page is the one positive asset claim', () => {
  // Without it "served as a prerendered asset" is a value no row ever takes,
  // and the build that renders the SQL dumps and not one page — the exact
  // failure `nitro.prerender.routes` exists to prevent — passes silently.
  expect(DEPLOYMENT_ROUTES.some((entry) => entry.delivery === 'asset')).toBe(
    true
  );
});

test('an artifact that matches the table reports nothing', () => {
  expect(verifyDeploymentRoutes(matchingArtifact())).toEqual([]);
});

test('only a small Worker entry that defers loading Nitro passes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'duxt-worker-entry-'));
  // Use the native ESM loader, just as the Cloudflare build check does.
  const check = (entry: string) =>
    spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '--eval',
        'const { verifyWorkerEntry } = await import(process.argv[1]); await verifyWorkerEntry(new URL(process.argv[2]));',
        new URL('../scripts/check-routes.ts', import.meta.url).href,
        pathToFileURL(entry).href
      ],
      { encoding: 'utf8' }
    );
  try {
    const eager = join(dir, 'eager.mjs');
    const lazy = join(dir, 'lazy.mjs');
    const inlined = join(dir, 'inlined.mjs');
    const handler =
      "export default { fetch() { return import('./nitro.mjs') } };";
    await Promise.all([
      writeFile(join(dir, 'nitro.mjs'), 'export default {};'),
      writeFile(eager, `import './nitro.mjs';\n${handler}`),
      writeFile(lazy, handler),
      writeFile(inlined, handler + ' '.repeat(4096))
    ]);

    const eagerResult = check(eager);
    expect(eagerResult.status).toBe(1);
    expect(eagerResult.stderr).toContain('eagerly imports ./nitro.mjs');
    const lazyResult = check(lazy);
    expect(lazyResult.status).toBe(0);
    const inlinedResult = check(inlined);
    expect(inlinedResult.status).toBe(1);
    expect(inlinedResult.stderr).toContain('limit 4096');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a worker route written into the artifact is reported', () => {
  const findings = verifyDeploymentRoutes([...matchingArtifact(), 'llms.txt']);

  expect(findings.join('\n')).toContain('/llms.txt');
  expect(findings).toHaveLength(1);
});

test('a section redirect with a static payload is reported', () => {
  const findings = verifyDeploymentRoutes([
    ...matchingArtifact(),
    'getting-started/_payload.json'
  ]);

  expect(findings).toHaveLength(1);
  expect(findings[0]).toContain('/{section}');
});

test.runIf(process.env.DUXT_DOCS_RELEASES !== 'few')(
  'a localized release alias with prerendered assets is reported',
  () => {
    const findings = verifyDeploymentRoutes([
      ...matchingArtifact(),
      'de-DE/v0.15.0/discovery/ai/_payload.json'
    ]);

    expect(findings).toHaveLength(1);
    expect(findings[0]).toContain('/{release-tag}/**');
  }
);

test('an asset route missing from the artifact is reported', () => {
  const anchor = DEPLOYMENT_ROUTES.find((entry) => entry.delivery === 'asset')!;
  const findings = verifyDeploymentRoutes(
    matchingArtifact().filter((file) => file !== anchor.probes[0])
  );

  expect(findings.join('\n')).toContain(anchor.probes[0]!);
});

test('page Markdown is matched by suffix, not by one example path', () => {
  // `…/page.md` is a family over arbitrary paths, so a single committed
  // example would go stale the moment that page was renamed.
  const findings = verifyDeploymentRoutes([
    ...matchingArtifact(),
    'guides/some-page-nobody-listed.md'
  ]);

  expect(findings.join('\n')).toContain('/{page}.md');
  expect(findings.join('\n')).toContain('guides/some-page-nobody-listed.md');
});

test('a build that wrote only the pages of the current edition is reported', () => {
  // A crawl that stops at the unprefixed edition leaves `main` and every
  // released version to the Worker, and nothing else in the build says so.
  const fewReleases = process.env.DUXT_DOCS_RELEASES === 'few';
  const edition =
    /^(?:[a-z]{2}-[A-Z]{2}\/)?(?:main|v\d+\.\d+\.\d+|0\.\d+\.x)\//;
  const findings = verifyDeploymentRoutes(
    matchingArtifact().filter((file) => !edition.test(file))
  ).join('\n');

  expect(findings).toContain('`main/index.html`');
  expect(findings).toContain('`main/writing/pages/index.html`');
  expect(findings).toContain(
    fewReleases
      ? '`v0.15.0/discovery/ai/index.html`'
      : '`0.15.x/discovery/ai/index.html`'
  );
  // The crawler reads a dotted edition root as a path with a file extension.
  expect(findings).toContain(
    fewReleases ? '`v0.5.0/index.html`' : '`0.5.x/index.html`'
  );
  expect(findings).toContain('`de-DE/main/writing/pages/index.html`');
});

/**
 * The second half: a handler the table forgot.
 *
 * `verifyDeploymentRoutes` only ever asks whether a CLASSIFIED route is on the
 * side the table claims, so a registered handler with no row at all is invisible
 * to it — which is the exact gap that let `llms-full.txt` and `rss.xml` go
 * unaccounted for before this file existed. Handlers are enumerable from the
 * same build the check already reads, so they are enumerated and every one of
 * them has to be either classified or exempted by name.
 */

/** A handler manifest in the shape Nitro generates it. */
const MANIFEST = `
const handlers = [
  { route: '', handler: _vOaGnc, lazy: false, middleware: true, method: undefined },
  { route: '/llms.txt', handler: _lazy_hCk4l8, lazy: true, middleware: false, method: "get" },
  { route: '/_og/d/**', handler: _lazy_6iVvmj, lazy: true, middleware: false, method: undefined }
];
`;

test('the handler manifest is read out of the bundle', () => {
  expect(parseHandlerRoutes(MANIFEST)).toEqual(['', '/llms.txt', '/_og/d/**']);
});

test('a minified manifest is read too', () => {
  // This is the shape the CLOUDFLARE bundle actually has, and the Node one
  // does not: no whitespace, `!1` for `false`, and a lazy handler written as an
  // arrow rather than an identifier. A regex that quietly matched none of it
  // would turn this check into a no-op against the only build it ever reads.
  expect(
    parseHandlerRoutes(
      `const handlers=[{route:"/mcp",handler:zXQlYV,lazy:!1,middleware:!1,method:void 0},` +
        `{route:"/llms.txt",handler:()=>import("../routes/llms.txt.get.mjs"),lazy:!0,middleware:!1,method:"get"}];`
    )
  ).toEqual(['/mcp', '/llms.txt']);
});

/** The handler routes the table itself claims, which is a passing build. */
function registeredHandlers(): string[] {
  return ['', ...DEPLOYMENT_ROUTES.flatMap((entry) => entry.handlers)];
}

test('a build whose handlers the table accounts for reports nothing', () => {
  expect(verifyHandlerCoverage(registeredHandlers())).toEqual([]);
});

test('a registered handler with no row and no exemption is reported', () => {
  const findings = verifyHandlerCoverage([
    ...registeredHandlers(),
    '/robots.txt.new'
  ]);

  expect(findings.join('\n')).toContain('/robots.txt.new');
  expect(findings).toHaveLength(1);
});

test('an exempted handler is not reported', () => {
  expect(
    verifyHandlerCoverage([
      ...registeredHandlers(),
      '/__nuxt_content/docs/query'
    ])
  ).toEqual([]);
});

test('the sitemap wildcard root is exempt without hiding new sitemap handlers', () => {
  expect(
    verifyHandlerCoverage([...registeredHandlers(), '/__sitemap__'])
  ).toEqual([]);
  expect(
    verifyHandlerCoverage([
      ...registeredHandlers(),
      '/__sitemap__',
      '/__sitemap__/new-endpoint'
    ]).join('\n')
  ).toContain('/__sitemap__/new-endpoint');
});

test('the MCP toolkit’s discovery documents under the MCP route are exempt', () => {
  // @nuxtjs/mcp-toolkit 0.24.2 registers them under the server's own path as
  // well as at the root; only the `.well-known` subtree is exempt, not `/mcp/`.
  expect(
    verifyHandlerCoverage([
      ...registeredHandlers(),
      '/mcp/.well-known/oauth-protected-resource',
      '/mcp/.well-known/openid-configuration',
      '/mcp/:handler/.well-known/oauth-authorization-server'
    ])
  ).toEqual([]);
  expect(
    verifyHandlerCoverage([...registeredHandlers(), '/mcp/new-endpoint']).join(
      '\n'
    )
  ).toContain('/mcp/new-endpoint');
});

test('every exemption says why the route is not the site’s to classify', () => {
  for (const entry of EXEMPT_HANDLERS) {
    // `''` is the middleware group and the one pattern that is not a path.
    if (entry.handler !== '') expect(entry.handler.startsWith('/')).toBe(true);
    expect(entry.why.length).toBeGreaterThan(0);
  }
});

test('no exemption covers a route the table classifies', () => {
  // A row wins over an exemption in `verifyHandlerCoverage`, so an overlap
  // never changes a verdict — it just leaves two answers for one route, and
  // the next reader cannot tell which of them was meant.
  const claimed = DEPLOYMENT_ROUTES.flatMap((entry) => entry.handlers);

  for (const entry of EXEMPT_HANDLERS) {
    const covered = claimed.filter((handler) =>
      entry.handler.endsWith('/')
        ? handler.startsWith(entry.handler)
        : handler === entry.handler
    );

    expect(covered).toEqual([]);
  }
});

test('a row naming a handler the build no longer registers is reported', () => {
  const findings = verifyHandlerCoverage(
    registeredHandlers().filter((route) => route !== '/llms.txt')
  );

  expect(findings.join('\n')).toContain('/llms.txt');
});

test('a bundle with no manifest in it fails open', () => {
  // A check that cannot find what it compares against must say so. Reporting
  // "nothing unclassified" from an empty reading is the one outcome that would
  // make this check worse than not having it.
  const findings = verifyHandlerCoverage([]);

  expect(findings.join('\n')).toContain('no handler manifest');
});

test('the classification carries the handler each row accounts for', () => {
  for (const entry of DEPLOYMENT_ROUTES) {
    if (
      ['/{page}.md', '/{section}', '/{release-tag}/**', '/demo/**'].includes(
        entry.route
      )
    )
      expect(entry.handlers).toEqual([]);
    else expect(entry.handlers.length).toBeGreaterThan(0);
  }
});

test.each([
  '/api/wiki-fixture',
  '/api/wikilinks-fixture',
  '/api/infobox-fixture',
  '/api/extension-fixture'
])('a published internal fixture handler is rejected: %s', (handler) => {
  expect(
    verifyHandlerCoverage([...registeredHandlers(), handler]).join('\n')
  ).toContain(handler);
});

test.each([
  'wiki/index.html',
  'wiki/target/index.html',
  'de-DE/wiki/category/modes/index.html',
  'page-types/index.html',
  'extension-fixture/fixture-section/index.html',
  'api/wiki-fixture/index.json',
  'api/wikilinks-fixture/index.json',
  'api/infobox-fixture/index.json',
  'api/extension-fixture/index.json'
])('a published internal fixture asset is rejected: %s', (file) => {
  expect(
    verifyDeploymentRoutes([...matchingArtifact(), file]).join('\n')
  ).toContain(file);
});

test('each Worker must register its own echo endpoint', () => {
  const landing = route('/api/landing/echo');
  expect(landing.handlers).toEqual(['/api/landing/echo']);
  const demo = demoRoutes.flatMap((entry) => entry.handlers);
  expect(demo).toContain('/echo');
  expect(demo).toContain('/echo/**:path');
  expect(demo).not.toContain(landing.route);
  expect(verifyHandlerCoverage(demo, demoRoutes)).toEqual([]);
  expect(
    verifyHandlerCoverage([...demo, landing.route], demoRoutes).join(' ')
  ).toContain(landing.route);
  expect(
    verifyHandlerCoverage(
      demo.filter((handler) => handler !== '/echo'),
      demoRoutes
    ).join(' ')
  ).toContain('no such route');
  expect(
    verifyHandlerCoverage(
      registeredHandlers().filter((handler) => handler !== landing.route)
    ).join(' ')
  ).toContain(landing.route);
  for (const probe of landing.probes)
    expect(
      verifyDeploymentRoutes([probe], demoRoutes, true).join(' ')
    ).toContain(probe);
});

test('published demo articles and categories are required assets', () => {
  const files = demoRoutes
    .filter((route) => route.delivery === 'asset')
    .flatMap((route) => route.probes)
    .filter((file) => !file.startsWith('wiki/'));
  const findings = verifyDeploymentRoutes(files, demoRoutes, true).join('\n');
  expect(findings).toContain('wiki/index.html');
  expect(findings).toContain('wiki/lumen-harbour/index.html');
  expect(findings).toContain('wiki/category/beacons/index.html');
});
