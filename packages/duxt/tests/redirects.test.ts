import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import {
  resolvedNitro,
  isLiteralPath,
  pageRedirectRules,
  pageRedirectRuleSets,
  reservedRoutes,
  servedRoutes,
  withdrawRedirects,
  withoutRedirectStubs,
  redirectSourcePages,
  nitroEnvs,
  redirectRules
} from '../modules/redirects';
import { staticPathKey } from '../modules/runtime/content-bundles/static-path';
import type { DuxtNitro } from '../modules/redirects';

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

describe('servedRoutes', () => {
  it("filters handlers by Nitro's environment rule", () => {
    expect(
      servedRoutes(
        [
          { route: '/always' },
          { route: '/prod', env: 'prod' },
          { route: '/dev', env: 'dev' },
          // Nuxt's `ServerHandler.env` may list several (review of #203,
          // round 5): any one of them is enough.
          { route: '/either', env: ['dev', 'prod'] },
          { route: '/neither', env: ['dev', 'cloudflare-module'] },
          { route: '/written', env: 'prerender' },
          { route: '/unwritten', env: 'prerender' },
          // A pattern reserves the paths written under it, never itself
          // (review of #203, round 7): `/catalog/two` keeps its redirect.
          { route: '/catalog/:id', env: 'prerender' },
          { route: '/wild/**', env: 'prerender' },
          { route: '/log', middleware: true },
          { route: '/always' },
          undefined,
          {}
        ],
        nitroEnvs(false, 'node-server'),
        // What the prerender wrote (`prerender:done`).
        ['/written', '/catalog/one']
      )
    ).toEqual(['/always', '/prod', '/either', '/written', '/catalog/one']);
  });
});

describe('staticPathKey', () => {
  // Nitro's static server answers a written file with and without the
  // trailing slash, so a bundle guard has to see both (review of #203,
  // round 10).
  it.each([
    ['/slash/', '/slash'],
    ['/slash', '/slash'],
    ['/slash//', '/slash'],
    ['/', '/'],
    ['/caf%C3%A9/', '/café'],
    ['/q/?a=1', '/q'],
    ['/bad%E0', '/bad%E0']
  ])('keys %j as %j', (path, key) => {
    expect(staticPathKey(path)).toBe(key);
  });
});

describe('pageRedirectRuleSets', () => {
  // Edition redirects and `redirectFrom` meet a site's own route rules
  // differently, so they are kept apart (review of #203, round 9).
  it('splits edition redirects from redirectFrom, which win a shared path', () => {
    const sets = pageRedirectRuleSets(
      [
        {
          path: '/php/install',
          collection: 'php',
          content: { redirectFrom: ['/setup'] }
        },
        { path: '/php/upgrade', collection: 'php', content: {} },
        // An unprefixed page claiming the main edition's bare `/upgrade`.
        {
          path: '/guide',
          collection: 'docs',
          content: { redirectFrom: ['/upgrade'] }
        }
      ],
      [
        { collection: 'php', prefix: '/php', edition: 'php' },
        { collection: 'docs', prefix: '' }
      ],
      ['php'],
      []
    );
    expect(Object.keys(sets.frontmatter).sort()).toEqual([
      '/php/setup',
      '/upgrade'
    ]);
    expect(sets.frontmatter['/upgrade']?.redirect.to).toBe('/guide');
    expect(sets.edition['/install']?.redirect.to).toBe('/php/install');
    expect(Object.keys(sets.edition)).not.toContain('/upgrade');
    expect(
      pageRedirectRules(
        [{ path: '/php/install', collection: 'php', content: {} }],
        [{ collection: 'php', prefix: '/php', edition: 'php' }],
        ['php'],
        []
      )
    ).toEqual(
      pageRedirectRuleSets(
        [{ path: '/php/install', collection: 'php', content: {} }],
        [{ collection: 'php', prefix: '/php', edition: 'php' }],
        ['php'],
        []
      ).edition
    );
  });
});

describe('withdrawRedirects', () => {
  it("takes off only the layer's redirect and keeps a module's settings", () => {
    const ours = { redirect: { to: '/php/late', statusCode: 301 as const } };
    const options: Record<string, unknown> = {
      '/late': { ...ours, headers: { 'x-module-rule': '1' } },
      '/gone': { ...ours, redirect: { to: '/php/gone', statusCode: 301 } },
      '/claimed': { redirect: { to: '/elsewhere', statusCode: 302 } },
      '/kept': { redirect: { to: '/php/kept', statusCode: 301 } }
    };
    const runtime: Record<string, unknown> = {
      '/late': { redirect: { to: '/php/late', statusCode: 301 }, cache: false }
    };

    withdrawRedirects([options, runtime, options, undefined], {
      '/late': ours,
      '/gone': { redirect: { to: '/php/gone', statusCode: 301 } },
      // A module that replaced the redirect owns it now.
      '/claimed': { redirect: { to: '/php/claimed', statusCode: 301 } },
      '/missing': { redirect: { to: '/php/missing', statusCode: 301 } }
    });

    expect(options).toEqual({
      '/late': { headers: { 'x-module-rule': '1' } },
      '/claimed': { redirect: { to: '/elsewhere', statusCode: 302 } },
      '/kept': { redirect: { to: '/php/kept', statusCode: 301 } }
    });
    expect(runtime).toEqual({ '/late': { cache: false } });
  });
});

describe('redirectSourcePages', () => {
  it('keeps what the rules read and drops the rest of each page', () => {
    const sources = [{ collection: 'docs', prefix: '', edition: undefined }];
    const pages = [
      {
        path: '/new',
        collection: 'docs',
        content: {
          redirectFrom: ['/old'],
          body: { type: 'minimark', value: [['p', {}, 'text']] },
          title: 'New'
        }
      },
      { path: '/other', collection: 'docs', content: { title: 'Other' } }
    ];

    const slim = redirectSourcePages(pages);

    expect(slim).toEqual([
      { path: '/new', collection: 'docs', content: { redirectFrom: ['/old'] } },
      { path: '/other', collection: 'docs', content: {} }
    ]);
    expect(pageRedirectRuleSets(slim, sources, [], ['de-DE'])).toEqual(
      pageRedirectRuleSets(pages, sources, [], ['de-DE'])
    );
  });
});

describe('withoutRedirectStubs', () => {
  // The file Nuxt itself gives a redirect's page, as installed — not a guess at
  // its name, which is what decides whether the filter matches anything.
  const stub = join(
    dirname(createRequire(import.meta.url).resolve('nuxt/package.json')),
    'dist/pages/runtime/component-stub.js'
  );
  const catchAll = {
    path: '/:slug(.*)*',
    file: '/layer/app/pages/[...slug].vue'
  };

  it("drops the stub pages of the layer's own redirects", () => {
    expect(existsSync(stub)).toBe(true);
    const pages = [
      catchAll,
      { path: '/old', file: stub },
      { path: '/de-DE/old', file: stub },
      // A site's own redirect keeps the page Nuxt gave it.
      { path: '/theirs', file: stub }
    ];

    expect(
      withoutRedirectStubs(pages, new Set(['/old', '/de-DE/old']))
    ).toEqual([catchAll, { path: '/theirs', file: stub }]);
  });

  it('keeps a real page on a path the layer also redirects', () => {
    const page = { path: '/old', file: '/site/app/pages/old.vue' };

    expect(withoutRedirectStubs([page], new Set(['/old']))).toEqual([page]);
  });
});

describe('reservedRoutes', () => {
  const nuxt = (dev: boolean, serverHandlers: unknown[] = []) =>
    ({
      options: {
        dev,
        rootDir: fileURLToPath(new URL('..', import.meta.url)),
        modulesDir: [],
        serverHandlers
      }
    }) as unknown as Parameters<typeof reservedRoutes>[0];

  /**
   * Nitro's options as `createNitro` resolves them, by the `nitropack` Nuxt
   * builds with.
   */
  async function nitro(
    rootDir: string,
    config: Record<string, unknown>
  ): Promise<DuxtNitro> {
    return resolvedNitro(nuxt(false), {
      rootDir,
      srcDir: join(rootDir, 'server'),
      preset: 'node-server',
      compatibilityDate: '2026-01-01',
      ...config
    });
  }

  function site(files: string[]) {
    const dir = mkdtempSync(join(tmpdir(), 'duxt-reserved-routes-'));
    for (const file of files) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      writeFileSync(join(dir, file), 'export default () => null;\n');
    }
    return dir;
  }

  // Review of #203, round 2: the MCP server survives a main-edition page at
  // the same unprefixed path, and so does a layer's own server route.
  it('keeps module handlers and server routes out of edition redirects', async () => {
    const dir = site(['server/routes/rss.xml.get.ts']);
    try {
      const reserved = await reservedRoutes(
        // What `@nuxtjs/mcp-toolkit` registers through `addServerHandler`.
        nuxt(false, [
          { route: '/mcp' },
          { route: '/mcp/deeplink' },
          { route: '/mcp/badge.svg' }
        ]),
        await nitro(dir, {})
      );

      const rules = pageRedirectRules(
        ['/php/mcp', '/php/rss.xml', '/php/install'].map((path) => ({
          path,
          collection: 'docs_php',
          content: {}
        })),
        [{ collection: 'docs_php', prefix: '/php', edition: 'php' }],
        ['php'],
        [],
        reserved
      );

      expect(Object.keys(rules)).toEqual(['/install']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // Reviews of #203, rounds 3 to 5: whatever Nitro's resolved options make
  // it serve is reserved, and nothing else — route groups, environment
  // suffixes, a scan directory relative to Nitro's `srcDir`, a custom API
  // base, and `nitro.ignore`.
  it('reserves exactly what Nitro scans, in the environment it runs in', async () => {
    const dir = site([
      'server/routes/llms.txt.get.ts',
      'server/routes/(system)/health.get.ts',
      'server/routes/status.get.prod.ts',
      'server/routes/preview.get.dev.ts',
      'server/routes/sitemap.prerender.ts',
      'server/routes/unscheduled.prerender.ts',
      'server/routes/catalog/[id].prerender.ts',
      'server/routes/wild/[...rest].prerender.ts',
      'server/routes/ignored.get.ts',
      'server/routes/items/[id].ts',
      'server/routes/notes.md',
      'server/middleware/log.ts',
      'server/extra/routes/metrics.get.ts',
      'server/backend/pulse.get.ts'
    ]);
    try {
      const config = {
        scanDirs: ['extra'],
        ignore: ['**/ignored.get.ts'],
        apiDir: 'backend',
        apiBaseURL: '/backend',
        // Scheduled, yet reserved by none of this: only what the prerender
        // WRITES is, once it has run (review of #203, round 10).
        prerender: { routes: ['/sitemap', '/catalog/one'] },
        routeRules: { '/wild/**': { prerender: true } },
        handlers: [
          { route: '/hot', env: 'dev', handler: 'hot.ts' },
          { route: '/edge', env: ['cloudflare-module'], handler: 'edge.ts' }
        ]
      };

      expect(
        (await reservedRoutes(nuxt(false), await nitro(dir, config))).sort()
      ).toEqual([
        '/backend/pulse',
        '/health',
        '/items/:id',
        '/llms.txt',
        '/metrics',
        '/status'
      ]);
      // In development Nitro serves `.dev` handlers and no `.prod` ones —
      // and always as `nitro-dev`, whatever the preset. It prerenders
      // nothing, so no `.prerender` handler reserves a path there.
      expect(
        (
          await reservedRoutes(
            nuxt(true),
            await nitro(dir, { ...config, dev: true })
          )
        ).sort()
      ).toEqual([
        '/backend/pulse',
        '/health',
        '/hot',
        '/items/:id',
        '/llms.txt',
        '/metrics',
        '/preview'
      ]);
      // A handler conditioned on the preset counts where it is the preset.
      expect(
        await reservedRoutes(
          nuxt(false),
          await nitro(dir, { ...config, preset: 'cloudflare-module' })
        )
      ).toContain('/edge');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
