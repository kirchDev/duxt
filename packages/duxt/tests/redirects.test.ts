import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  isLiteralPath,
  pageRedirectRules,
  reservedRoutes,
  nitroRoute,
  serverRoutes,
  redirectRules
} from '../modules/redirects';

describe('redirectRules', () => {
  it('resolves an old URL against the page own source prefix', () => {
    // The frontmatter says `/old/url`; the site serves the page at
    // `/duxt/guide`, so the rule has to be written at `/duxt/old/url`.
    const rules = redirectRules(
      [{ path: '/duxt/guide', prefix: '/duxt', redirectFrom: ['/old/url'] }],
      []
    );

    expect(rules['/duxt/old/url']).toEqual({
      redirect: { to: '/duxt/guide', statusCode: 301 }
    });
  });

  it('writes one rule per locale that appears in a URL', () => {
    const rules = redirectRules(
      [{ path: '/guide', prefix: '', redirectFrom: ['/old'] }],
      ['de-DE']
    );

    expect(Object.keys(rules).sort()).toEqual(['/de-DE/old', '/old']);
    expect(rules['/de-DE/old']!.redirect.to).toBe('/de-DE/guide');
  });

  it('leaves an entry that already carries the prefix alone', () => {
    const rules = redirectRules(
      [{ path: '/duxt/guide', prefix: '/duxt', redirectFrom: ['/duxt/old'] }],
      []
    );

    expect(Object.keys(rules)).toEqual(['/duxt/old']);
  });

  it('refuses to redirect a page to itself', () => {
    const rules = redirectRules(
      [{ path: '/guide', prefix: '', redirectFrom: ['/guide'] }],
      []
    );

    expect(rules).toEqual({});
  });
});

/**
 * Route rules match by pattern, so a pattern in a page's frontmatter would be a
 * rule over every URL it matches — written by whoever may edit that page.
 */
describe('isLiteralPath', () => {
  it.each(['/old', '/old/url', '/old/', '/v1.2/guide', '/a-b_c'])(
    'accepts %j',
    (path) => {
      expect(isLiteralPath(path)).toBe(true);
    }
  );

  it.each([
    'old',
    '/**',
    '/api/**',
    '/:slug',
    '/a/:id/b',
    '/a/../mcp',
    '/./a',
    '//evil.test',
    '/a//b',
    '/a\\b'
  ])('refuses %j', (path) => {
    expect(isLiteralPath(path)).toBe(false);
  });

  it('writes no rule for a pattern a page names', () => {
    const rules = redirectRules(
      [{ path: '/guide', prefix: '', redirectFrom: ['/**', '/:slug', '/old'] }],
      []
    );

    expect(Object.keys(rules)).toEqual(['/old']);
  });
});

describe('pageRedirectRules', () => {
  const sources = [
    { collection: 'docs_php', prefix: '/php', edition: 'php' },
    { collection: 'docs_go', prefix: '/go', edition: 'go' }
  ];

  it('adds the main edition unprefixed URLs beside each redirectFrom', () => {
    const rules = pageRedirectRules(
      [
        { path: '/php/install', collection: 'docs_php', content: {} },
        {
          path: '/go/setup',
          collection: 'docs_go',
          content: { redirectFrom: ['/old-setup'] }
        }
      ],
      sources,
      ['php', 'go'],
      []
    );

    expect(rules).toEqual({
      '/install': { redirect: { to: '/php/install', statusCode: 301 } },
      '/go/old-setup': { redirect: { to: '/go/setup', statusCode: 301 } }
    });
  });

  it("lets a page's own redirectFrom win over the edition redirect", () => {
    const rules = pageRedirectRules(
      [
        { path: '/php/install', collection: 'docs_php', content: {} },
        // A source at the root, outside the group, whose page used to live
        // at `/install` — the same path the main edition would claim.
        {
          path: '/guide',
          collection: 'docs',
          content: { redirectFrom: ['/install'] }
        }
      ],
      [...sources, { collection: 'docs', prefix: '' }],
      ['php', 'go'],
      []
    );

    expect(rules['/install']!.redirect.to).toBe('/guide');
  });

  it('writes only redirectFrom rules on a site without editions', () => {
    const rules = pageRedirectRules(
      [{ path: '/guide', collection: 'docs', content: {} }],
      [{ collection: 'docs', prefix: '' }],
      [],
      []
    );

    expect(rules).toEqual({});
  });
});

describe('nitroRoute', () => {
  it.each([
    ['index.ts', '/', '/'],
    ['index.get.ts', '/', '/'],
    ['index.ts', '/api', '/api'],
    ['(system)/health.get.ts', '/', '/health'],
    ['status.get.prod.ts', '/', '/status'],
    ['status.prerender.ts', '/', '/status'],
    ['llms.txt.get.ts', '/', '/llms.txt'],
    ['[...].ts', '/', '/**'],
    ['users/[id]/index.post.dev.ts', '/api', '/api/users/:id']
  ])('%s under %s is %s, as Nitro scans it', (file, base, route) => {
    expect(nitroRoute(file, base)).toBe(route);
  });
});

describe('serverRoutes', () => {
  it("reads the routes a layer's server directory serves, as route patterns", () => {
    const dir = mkdtempSync(join(tmpdir(), 'duxt-server-routes-'));
    try {
      for (const file of [
        'routes/llms.txt.get.ts',
        'routes/demo/echo.ts',
        'routes/foo/index.get.ts',
        'routes/items/[id].ts',
        'routes/all/[...slug].ts',
        'api/search.post.ts',
        'api/index.ts',
        'middleware/log.ts',
        'routes/notes.md',
        'routes/(system)/health.get.ts',
        'routes/status.get.prod.ts',
        'routes/ping.prod.ts',
        'routes/(group)/nested/(inner)/deep.tsx',
        'routes/files/[...path].get.ts'
      ]) {
        mkdirSync(dirname(join(dir, file)), { recursive: true });
        writeFileSync(join(dir, file), '');
      }

      // Nitro's own rule: route groups vanish, method and environment
      // suffixes come off (review of #203, round 3).
      expect(serverRoutes([dir, join(dir, 'missing')]).sort()).toEqual([
        '/all/**:slug',
        '/api',
        '/api/search',
        '/demo/echo',
        '/files/**:path',
        '/foo',
        '/health',
        '/items/:id',
        '/llms.txt',
        '/nested/deep',
        '/ping',
        '/status'
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('reservedRoutes', () => {
  // Review of #203, round 2: the MCP server survives a main-edition page at
  // the same unprefixed path, and so does a layer's own server route.
  it('keeps module handlers and layer server routes out of edition redirects', () => {
    const dir = mkdtempSync(join(tmpdir(), 'duxt-reserved-routes-'));
    try {
      mkdirSync(join(dir, 'server/routes'), { recursive: true });
      writeFileSync(join(dir, 'server/routes/rss.xml.get.ts'), '');
      const nuxt = {
        options: {
          // What `@nuxtjs/mcp-toolkit` registers through `addServerHandler`.
          serverHandlers: [
            { route: '/mcp' },
            { route: '/mcp/deeplink' },
            { route: '/mcp/badge.svg' }
          ],
          _layers: [{ config: { rootDir: dir } }]
        }
      } as unknown as Parameters<typeof reservedRoutes>[0];

      const rules = pageRedirectRules(
        ['/php/mcp', '/php/rss.xml', '/php/install'].map((path) => ({
          path,
          collection: 'docs_php',
          content: {}
        })),
        [{ collection: 'docs_php', prefix: '/php', edition: 'php' }],
        ['php'],
        [],
        reservedRoutes(nuxt)
      );

      expect(Object.keys(rules)).toEqual(['/install']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  // Review of #203, round 4: Nitro's own scan configuration decides what it
  // serves, and a handler counts only where Nitro bundles it.
  it("reserves what Nitro's scan config serves, in the environment it runs in", () => {
    const dir = mkdtempSync(join(tmpdir(), 'duxt-reserved-config-'));
    try {
      for (const file of [
        'extra/routes/metrics.get.ts',
        'server/backend/pulse.get.ts',
        'server/routes/preview.get.dev.ts',
        'server/routes/sitemap.prerender.ts'
      ]) {
        mkdirSync(dirname(join(dir, file)), { recursive: true });
        writeFileSync(join(dir, file), '');
      }
      const nuxt = (dev: boolean) =>
        ({
          options: {
            dev,
            serverHandlers: [
              { route: '/hot', env: 'dev' },
              { route: '/edge', env: 'cloudflare-module' }
            ],
            _layers: [{ config: { rootDir: dir } }]
          }
        }) as unknown as Parameters<typeof reservedRoutes>[0];
      const nitro = {
        scanDirs: [join(dir, 'extra')],
        apiDir: 'backend',
        apiBaseURL: '/backend'
      };

      expect(reservedRoutes(nuxt(false), nitro).sort()).toEqual([
        '/backend/pulse',
        '/metrics',
        '/sitemap'
      ]);
      expect(
        reservedRoutes(nuxt(true), {
          ...nitro,
          preset: 'cloudflare-module'
        }).sort()
      ).toEqual([
        '/backend/pulse',
        '/edge',
        '/hot',
        '/metrics',
        '/preview',
        '/sitemap'
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
