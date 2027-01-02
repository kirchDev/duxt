import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Nuxt } from '@nuxt/schema';
import { describe, expect, it, vi } from 'vitest';
import {
  assembleParts,
  capturePart,
  setupSplitPrerender
} from '../build/prerender/build';
import { splitBuildId } from '../build/prerender/inputs';
import {
  readPageAnalysis,
  samplePageCache,
  stagePageCache,
  takeCachedPages,
  verifyCachedSamples,
  writePageAnalysis,
  writePageCacheReceipt
} from '../build/prerender/page-cache';
import {
  restoreParseCache,
  separateParseCache,
  snapshotParseCache
} from '../build/content/content-cache';
import {
  hashBytes,
  planId,
  planShards,
  readPart,
  type PrerenderFile,
  type PrerenderPlan
} from '../build/prerender/plan';
import {
  assemble,
  checkerSource,
  extractPayload,
  planOf,
  readSitemapEntry,
  renderEverything,
  renderWithCache,
  type SitemapEntry,
  type SitemapHook,
  type SitePage
} from './fixtures/split-assembly';

/** A validated cache generation of three pages in two groups, and its plan. */
function cachedSite(root: string) {
  const output = join(root, 'output');
  const cache = join(root, 'cache');
  const plan: PrerenderPlan = {
    version: 1,
    buildId: 'a'.repeat(64),
    clientAssets: 'b'.repeat(64),
    preset: 'cloudflare-module',
    parts: 1,
    routes: [
      { path: '/first', owner: 1, group: 'en', input: 'c'.repeat(64) },
      { path: '/second', owner: 1, group: 'en', input: 'd'.repeat(64) },
      { path: '/de/guide', owner: 1, group: 'de', input: 'e'.repeat(64) }
    ]
  };
  const files = plan.routes.map(({ path }): PrerenderFile => {
    const fileName = path.slice(1) + '/index.html';
    const file = join(output, 'public', fileName);
    mkdirSync(dirname(file), { recursive: true });
    const html = `<html>${path}</html>`;
    writeFileSync(file, html);
    return {
      route: path,
      fileName,
      hash: hashBytes(html),
      contentType: 'text/html',
      assets: []
    };
  });
  writePageCacheReceipt(output, plan, files);
  return { output, cache, plan, files };
}

type AnalysedPage = [
  route: string,
  hash: string,
  value: { links: unknown; sitemap?: SitemapEntry }
];

const extraImage = { loc: 'https://docs.example/extra.png' };

/** What the installed sitemap module reads from a page on its own. */
async function sitemapEntry(route: string, contents: string) {
  const page: Parameters<typeof readSitemapEntry>[0] = {
    route,
    contents,
    fileName: '/index.html'
  };
  await readSitemapEntry(page);
  return page._sitemap!;
}

/** Hands the analysis of its pages to the one shard, as `part.json` names it. */
function stageAnalysis(
  shards: string,
  lines: AnalysedPage[],
  damaged: string | false = false
) {
  const part = join(shards, '1');
  const hashes = writePageAnalysis(part, lines);
  if (damaged) hashes.set(damaged, '0'.repeat(64));
  const path = join(part, 'part.json');
  writeFileSync(
    path,
    JSON.stringify({
      ...(JSON.parse(readFileSync(path, 'utf8')) as object),
      linkHashes: Object.fromEntries(hashes)
    })
  );
}

type AnalysisLine = [
  route: string,
  hash: string,
  value: { links: { links: { link: string }[] } }
];

/**
 * A validated generation of three pages in one group, made by the assembly
 * itself: its receipt, its pages and the analysis of each.
 */
async function analysedGeneration(root: string) {
  const pages: SitePage[] = [
    {
      path: '/source',
      html: '<html><a href="/target">Target</a></html>',
      group: 'en',
      input: 'c'.repeat(64)
    },
    {
      path: '/target',
      html: '<html><h1 id="heading">Target</h1></html>',
      group: 'en',
      input: 'd'.repeat(64)
    },
    {
      path: '/other',
      html: '<html><a href="/source">Source</a></html>',
      group: 'en',
      input: 'e'.repeat(64)
    }
  ];
  const plan = planOf(pages);
  const shards = join(root, 'first-shards');
  renderEverything(shards, plan, pages);
  const result = join(root, 'first');
  const { checked } = await assemble(root, result, plan, shards);
  expect([...checked.values()].map(({ reused }) => reused)).toEqual([
    false,
    false,
    false
  ]);
  const cache = join(root, 'cache');
  stagePageCache(result, cache);
  return { cache, pages };
}

describe('split prerender performance', () => {
  /**
   * What a build of an empty site is identified by, in this environment: all
   * of its inputs, or the ones the pages of a cache share.
   */
  function withFingerprint(
    check: (fingerprint: (kind?: 'all' | 'shared') => string) => void
  ) {
    const root = mkdtempSync(join(tmpdir(), 'duxt-build-inputs-'));
    try {
      const nuxt = {
        options: {
          rootDir: root,
          workspaceDir: root,
          app: {},
          runtimeConfig: { app: {} },
          _layers: [],
          build: {
            templates: [
              {
                filename: 'content/manifest.ts',
                options: { manifest: { dump: [] } }
              }
            ]
          }
        }
      } as unknown as Parameters<typeof splitBuildId>[0];
      check((kind = 'shared') =>
        splitBuildId(
          nuxt,
          'cloudflare-module',
          [],
          kind === 'shared'
            ? {
                content: [],
                ignoreWorkspaceFile: () => false,
                remoteIdentity: () => undefined
              }
            : undefined
        )
      );
    } finally {
      vi.unstubAllEnvs();
      rmSync(root, { recursive: true, force: true });
    }
  }

  it('changes the shared cache fingerprint when the deployment adds or rotates the PostHog key', () => {
    withFingerprint((fingerprint) => {
      vi.stubEnv('DUXT_POSTHOG_KEY', '');
      const withoutAnalytics = fingerprint();
      vi.stubEnv('DUXT_POSTHOG_KEY', 'phc_test_first');
      const firstKey = fingerprint();
      expect(firstKey).not.toBe(withoutAnalytics);
      vi.stubEnv('DUXT_POSTHOG_KEY', 'phc_test_rotated');
      expect(fingerprint()).not.toBe(firstKey);
    });
  });

  it('plans the same build for a shard that renders on several threads', () => {
    withFingerprint((fingerprint) => {
      for (const kind of ['all', 'shared'] as const) {
        vi.stubEnv('DUXT_PRERENDER_WORKERS', undefined);
        const one = fingerprint(kind);
        vi.stubEnv('DUXT_PRERENDER_WORKERS', '3');
        expect(fingerprint(kind)).toBe(one);
      }
    });
  });

  it('counts the restore and verification of reused pages when it sizes the shards', () => {
    const cached = Array.from(
      { length: 1_000 },
      (_, index) => `/cached/${index}`
    );
    const paths = [...cached, '/new'];
    const reuse = new Set(cached);
    const history = new Map([['/new', 30_000]]);
    const auto = { parts: 'auto' } as const;
    // 1,000 reused pages at 3 ms and one fresh page of 30 s: 33 s of work.
    expect(
      planShards(paths, { ...auto, minutesPerShard: 0.3 }, history, reuse).parts
    ).toBe(2);
    expect(
      planShards(paths, { ...auto, minutesPerShard: 1 }, history, reuse).parts
    ).toBe(1);
    // Rendering eight routes at once, a route's cost is eight times the
    // shard's own time: so is that of a reused page. 54 s of work.
    expect(
      planShards(paths, { ...auto, minutesPerShard: 0.6 }, history, reuse).parts
    ).toBe(1);
    expect(
      planShards(paths, { ...auto, minutesPerShard: 0.6 }, history, reuse, 8)
        .parts
    ).toBe(2);
    // By size a reused page is a hundredth of a page: 11 pages of work.
    expect(
      planShards(paths, { ...auto, pagesPerShard: 4 }, history, reuse).parts
    ).toBe(3);
    expect(
      planShards(paths, { ...auto, pagesPerShard: 11 }, history, reuse).parts
    ).toBe(1);
    // A build that renders nothing still spreads what it must restore.
    const allCached = planShards(
      cached,
      { ...auto, minutesPerShard: 0.02 },
      new Map(),
      reuse
    );
    expect(allCached.parts).toBe(3);
    expect(new Set(allCached.routes.map(({ owner }) => owner))).toEqual(
      new Set([1, 2, 3])
    );
    expect(
      planShards(cached, { ...auto, maxParts: 2 }, new Map(), reuse).parts
    ).toBe(1);
  });

  it('can partition by page across locales without reordering the inventory', () => {
    const paths = ['/guide', '/start', '/de/guide', '/de/start'];
    const pageKeys = new Map([
      ['/guide', 'main\0/guide'],
      ['/start', 'main\0/start'],
      ['/de/guide', 'main\0/guide'],
      ['/de/start', 'main\0/start']
    ]);
    const history = new Map([
      ['/start', 10],
      ['/guide', 20],
      ['/de/start', 40],
      ['/de/guide', 30]
    ]);
    const sizing = { parts: 2, pageKeys };
    const cold = planShards(paths, sizing, history, new Set());
    expect(cold.routes).toEqual([
      { path: '/guide', owner: 1, cost: 20 },
      { path: '/start', owner: 2, cost: 10 },
      { path: '/de/guide', owner: 1, cost: 30 },
      { path: '/de/start', owner: 2, cost: 40 }
    ]);
    const auto = { parts: 'auto', pagesPerShard: 2 } as const;
    const owners = (keys?: Map<string, string>, reuse = new Set<string>()) =>
      planShards(
        paths,
        { ...auto, pageKeys: keys },
        new Map(),
        reuse
      ).routes.map(({ owner }) => owner);
    expect(owners()).toEqual([1, 1, 2, 2]);
    expect(owners(pageKeys)).toEqual([1, 2, 1, 2]);
    // A boundary can split a page's translations. Break ties by full path.
    const split = planShards(
      paths,
      { parts: 4, pageKeys },
      new Map(),
      new Set()
    );
    expect(split.routes.map(({ owner }) => owner)).toEqual([2, 4, 1, 3]);
    const reuse = new Set(['/de/start']);
    expect(owners(pageKeys, reuse)).toEqual(owners(undefined, reuse));
  });

  it('sizes the shards and owns every route, fresh or reused', () => {
    const paths = ['/cached', '/sample', '/new', '/another'];
    const history = new Map([
      ['/cached', 600_000],
      ['/sample', 90_000],
      ['/another', 30_000]
    ]);
    const reuse = new Set(['/cached']);
    const sizing = { parts: 'auto', minutesPerShard: 2 } as const;
    expect(planShards(paths, sizing, history, reuse)).toEqual({
      parts: 2,
      routes: [
        { path: '/cached', owner: 1 },
        { path: '/sample', owner: 1, cost: 90_000 },
        { path: '/new', owner: 2, cost: 90_000 },
        { path: '/another', owner: 2, cost: 30_000 }
      ]
    });
    expect(
      planShards(paths, { parts: 'auto', pagesPerShard: 4 }, history, reuse)
        .parts
    ).toBe(1);
    expect(
      planShards(paths, { ...sizing, maxParts: 1 }, history, reuse).parts
    ).toBe(1);
    expect(
      planShards(paths, { parts: 4, maxParts: 1 }, history, reuse).parts
    ).toBe(4);
    expect(
      planShards(paths, { ...sizing, pagesPerShard: 2 }, new Map(), reuse).parts
    ).toBe(2);
    expect(planShards([], sizing, history, reuse).parts).toBe(1);
  });

  it('requires a referenced static Open Graph image even if the renderer skipped it', () => {
    const root = mkdtempSync(join(tmpdir(), 'duxt-missing-og-'));
    try {
      const image = '/_og/s/o_0123456789abcdef.png';
      const page = {
        path: '/guide',
        group: 'en',
        input: 'a'.repeat(64),
        html: `<meta property="og:image" content="https://docs.example${image}">`
      };
      const plan = planOf([page]);
      const rendered = join(root, 'rendered');
      mkdirSync(join(rendered, 'guide'), { recursive: true });
      writeFileSync(join(rendered, 'guide/index.html'), page.html);
      const capture = (link: string) =>
        capturePart(
          plan,
          1,
          [
            {
              route: page.path,
              fileName: '/guide/index.html',
              contentType: 'text/html',
              duxtLinks: [link]
            }
          ],
          rendered,
          mkdtempSync(join(root, 'shard-')),
          undefined,
          undefined
        );
      expect(() => capture(image)).toThrow(
        /missing.*\/_og\/s\/o_0123456789abcdef.png.*\/guide/i
      );
      expect(capture('/_og/d/card.png')).toHaveLength(1);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('refuses a shard that lost both an image and its record even when another shard has it', () => {
    const root = mkdtempSync(join(tmpdir(), 'duxt-shared-og-'));
    try {
      const image = '/_og/s/o_0123456789abcdef.png';
      const pages = ['/guide', '/de/guide'].map((path) => ({
        path,
        group: 'docs',
        input: 'a'.repeat(64),
        html: `<img src="${image}">`
      }));
      const plan = planOf(pages);
      plan.parts = 2;
      plan.routes[1]!.owner = 2;
      const shards = join(root, 'shards');
      for (const [index, page] of pages.entries()) {
        const part = index + 1;
        const dir = join(shards, String(part));
        const fileName = page.path.slice(1) + '/index.html';
        const data = Buffer.from('one shared image');
        mkdirSync(join(dir, 'public', page.path), { recursive: true });
        mkdirSync(join(dir, 'public/_og/s'), { recursive: true });
        writeFileSync(join(dir, 'public', fileName), page.html);
        writeFileSync(join(dir, 'public', image), data);
        const routes = [
          {
            route: page.path,
            fileName,
            hash: hashBytes(page.html),
            assets: [image],
            contentType: 'text/html'
          },
          {
            route: image,
            fileName: image.slice(1),
            hash: hashBytes(data),
            contentType: 'image/png'
          }
        ];
        writeFileSync(
          join(dir, 'part.json'),
          JSON.stringify({
            version: 1,
            plan: planId(plan),
            part,
            clientAssets: plan.clientAssets,
            routes
          })
        );
      }
      const merge = (target: string) =>
        assembleParts(plan, shards, join(root, target), plan.clientAssets);
      expect(merge('intact')).toHaveLength(3);
      const receipt = join(shards, '2/part.json');
      const damaged = readPart(receipt);
      damaged.routes.pop();
      writeFileSync(receipt, JSON.stringify(damaged));
      rmSync(join(shards, '2/public', image));
      expect(() => merge('missing')).toThrow(
        /missing.*\/_og\/s\/o_0123456789abcdef.png.*\/de\/guide/i
      );
      const first = join(shards, '1/part.json');
      const wrong = readPart(first);
      wrong.routes[1]!.contentType = 'text/html';
      writeFileSync(first, JSON.stringify(wrong));
      expect(() => merge('wrong-type')).toThrow(
        /Shard 1 is missing.*\/_og\/s\/o_0123456789abcdef.png.*\/guide/
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('refers a shard to the pages it reuses and assembles their bytes from the page cache', () => {
    const root = mkdtempSync(join(tmpdir(), 'duxt-page-reference-'));
    const { output, cache, plan, files } = cachedSite(root);
    try {
      stagePageCache(output, cache);
      samplePageCache(plan, cache, 'a completed workflow attempt');
      const cached = takeCachedPages(plan, 1, cache);
      const [reused] = [...cached.reuse.keys()];
      const rendered = join(root, 'rendered');
      const part = join(root, 'shards/1');
      const fresh = files.filter(({ route }) => cached.sample.has(route));
      for (const { fileName } of fresh) {
        mkdirSync(dirname(join(rendered, fileName)), { recursive: true });
        writeFileSync(
          join(rendered, fileName),
          readFileSync(join(output, 'public', fileName))
        );
      }
      const records = capturePart(
        plan,
        1,
        fresh.map(({ route, fileName, contentType }) => ({
          route,
          fileName: `/${fileName}`,
          contentType,
          duxtLinks: []
        })),
        rendered,
        part,
        cached,
        cache
      );
      const reference = records.find(({ route }) => route === reused)!;
      expect(reference).toMatchObject({ cache: 'hit', origin: 'cache' });
      expect(records.filter(({ origin }) => origin).length).toBe(1);
      expect(() =>
        readFileSync(join(part, 'public', reference.fileName))
      ).toThrow(/ENOENT/);
      writeFileSync(
        join(part, 'part.json'),
        JSON.stringify({
          version: 1,
          plan: planId(plan),
          part: 1,
          clientAssets: plan.clientAssets,
          routes: records
        })
      );

      const shards = join(root, 'shards');
      const assembled = join(root, 'assembled');
      expect(
        assembleParts(plan, shards, assembled, plan.clientAssets, cache).map(
          ({ route }) => route
        )
      ).toEqual(['/de/guide', '/first', '/second']);
      for (const { fileName, route } of files)
        expect(readFileSync(join(assembled, fileName), 'utf8')).toBe(
          `<html>${route}</html>`
        );

      expect(() =>
        assembleParts(plan, shards, join(root, 'uncached'), plan.clientAssets)
      ).toThrow(`needs the page cache: ${reference.fileName}`);
      mkdirSync(dirname(join(part, 'public', reference.fileName)), {
        recursive: true
      });
      writeFileSync(join(part, 'public', reference.fileName), 'stray', {
        flag: 'wx'
      });
      expect(() =>
        assembleParts(
          plan,
          shards,
          join(root, 'stray'),
          plan.clientAssets,
          cache
        )
      ).toThrow(`Unrecorded shard output: ${reference.fileName}`);
      rmSync(join(part, 'public', reference.fileName));
      writeFileSync(join(cache, 'public', reference.fileName), 'changed');
      expect(() =>
        assembleParts(
          plan,
          shards,
          join(root, 'modified'),
          plan.clientAssets,
          cache
        )
      ).toThrow(`Missing or modified output in shard 1: ${reference.fileName}`);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('plans reuse from a receipt alone and leaves the bytes to the shards', () => {
    const root = mkdtempSync(join(tmpdir(), 'duxt-page-receipt-'));
    const { output, cache, plan } = cachedSite(root);
    try {
      stagePageCache(output, cache);
      const receipt = join(root, 'receipt');
      mkdirSync(receipt);
      writeFileSync(
        join(receipt, '.duxt-page-cache.json'),
        readFileSync(join(cache, '.duxt-page-cache.json'))
      );
      const planned = structuredClone(plan);
      expect(samplePageCache(planned, receipt, 'seed').size).toBe(1);
      expect(planned.routes.filter(({ sampleHash }) => sampleHash).length).toBe(
        2
      );
      // The shard that owns the page still checks the bytes it restored.
      expect(takeCachedPages(planned, 1, receipt).reuse.size).toBe(0);
      expect(takeCachedPages(planned, 1, cache).reuse.size).toBe(1);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('hands a page analysis back only for the generation and the bytes it was made from', async () => {
    const root = mkdtempSync(join(tmpdir(), 'duxt-page-analysis-'));
    try {
      const { cache, pages } = await analysedGeneration(root);
      const known = readPageAnalysis(planOf(pages), cache);
      expect([...known.keys()].sort()).toEqual([
        '/other',
        '/source',
        '/target'
      ]);
      expect(known.get('/source')).toEqual({
        hash: hashBytes(pages[0]!.html),
        value: {
          links: {
            title: '',
            ids: [],
            links: [{ role: '', link: '/target', textContent: 'Target' }]
          },
          sitemap: { loc: '/source' }
        }
      });
      expect(
        readPageAnalysis({ ...planOf(pages), buildId: 'f'.repeat(64) }, cache)
          .size
      ).toBe(0);
      expect(readPageAnalysis(planOf(pages), undefined).size).toBe(0);
      expect(readPageAnalysis(planOf(pages), join(root, 'absent')).size).toBe(
        0
      );

      // The page was edited: its analysis is the generation's own and intact,
      // and still says nothing about the new bytes.
      const edited = pages.map((page) =>
        page.path === '/source'
          ? {
              ...page,
              html: '<html><a href="/elsewhere">Elsewhere</a></html>',
              input: hashBytes('edited source')
            }
          : page
      );
      const plan = planOf(edited);
      const shards = join(root, 'edited-shards');
      expect(
        renderWithCache(root, shards, plan, edited, cache, ['/other']).rendered
      ).toEqual(['/source', '/other']);
      const { checked } = await assemble(
        root,
        join(root, 'edited'),
        plan,
        shards,
        cache
      );
      expect(checked.get('/target')!.reused).toBe(true);
      expect(checked.get('/source')).toEqual({
        reused: false,
        payload: {
          title: '',
          ids: [],
          links: [{ role: '', link: '/elsewhere', textContent: 'Elsewhere' }]
        }
      });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it.each([
    [
      'a changed link',
      (line: AnalysisLine) => {
        line[2].links.links[0]!.link = '/targed';
      }
    ],
    [
      'an emptied link list',
      (line: AnalysisLine) => {
        line[2].links.links = [];
      }
    ]
  ])(
    'parses a reused page again when its stored analysis holds %s',
    async (_name, damage) => {
      const root = mkdtempSync(join(tmpdir(), 'duxt-page-analysis-'));
      try {
        const { cache, pages } = await analysedGeneration(root);
        const receipt = readFileSync(join(cache, '.duxt-page-cache.json'));
        const stored = join(cache, '.duxt-page-analysis.jsonl');
        writeFileSync(
          stored,
          readFileSync(stored, 'utf8')
            .split('\n')
            .filter(Boolean)
            .map((text) => {
              const line = JSON.parse(text) as AnalysisLine;
              if (line[0] === '/source') damage(line);
              return `${JSON.stringify(line)}\n`;
            })
            .join('')
        );

        const plan = planOf(pages);
        const shards = join(root, 'next-shards');
        // The sample, every page and the receipt are as the generation left them.
        expect(
          renderWithCache(root, shards, plan, pages, cache, ['/other'])
        ).toEqual({ reused: ['/source', '/target'], rendered: ['/other'] });
        expect(readFileSync(join(cache, '.duxt-page-cache.json'))).toEqual(
          receipt
        );
        const result = join(root, 'next');
        const { checked } = await assemble(root, result, plan, shards, cache);
        const target = { role: '', link: '/target', textContent: 'Target' };
        expect(checked.get('/source')).toEqual({
          reused: false,
          payload: { title: '', ids: [], links: [target] }
        });
        expect(checked.get('/target')!.reused).toBe(true);
        // The next generation stores what the parse found, not what it was handed.
        stagePageCache(result, join(root, 'next-cache'));
        expect(
          readPageAnalysis(planOf(pages), join(root, 'next-cache')).get(
            '/source'
          )!.value
        ).toEqual({
          links: { title: '', ids: [], links: [target] },
          sitemap: { loc: '/source' }
        });
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  );

  it.each([
    'valid',
    'changed bytes',
    'bad links in the sample',
    'bad sitemap entry in the sample',
    'damaged line'
  ] as const)(
    'checks shard analysis against fresh HTML and retains every link and sitemap entry with %s',
    async (scenario) => {
      const root = mkdtempSync(join(tmpdir(), 'duxt-shard-analysis-'));
      try {
        const pages = (await analysedGeneration(root)).pages.map((page) => ({
          ...page,
          html: page.html.replace('</html>', `<img src="${page.path}.png">$&`)
        }));
        const plan = planOf(pages);
        const shards = join(root, 'shards');
        renderEverything(shards, plan, pages);
        const lines: AnalysedPage[] = [];
        for (const { path, html } of pages) {
          const stale = scenario === 'changed bytes' && path === '/source';
          const bad = path !== '/target' && scenario;
          const empty = '<html></html>';
          lines.push([
            path,
            hashBytes(stale ? 'old' : html),
            {
              links: await extractPayload(
                stale || bad === 'bad links in the sample' ? empty : html
              ),
              sitemap: await sitemapEntry(
                path,
                stale || bad === 'bad sitemap entry in the sample'
                  ? empty
                  : html
              )
            }
          ]);
        }
        stageAnalysis(shards, lines, scenario === 'damaged line' && '/source');
        const { checked, sitemap, written } = await assemble(
          root,
          join(root, 'result'),
          plan,
          shards
        );
        expect(written).toEqual(['/other', '/source', '/target']);
        const sampled = scenario.endsWith('in the sample');
        const reused = {
          '/other': false,
          '/source': scenario === 'valid',
          '/target': !sampled
        };
        for (const { path, html } of pages) {
          const wanted = reused[path as keyof typeof reused];
          expect(checked.get(path)).toEqual({
            reused: wanted,
            payload: await extractPayload(html)
          });
          expect(sitemap.get(path)).toEqual({
            reused: wanted,
            entry: {
              loc: path,
              images: [{ loc: `https://docs.example${path}.png` }]
            }
          });
        }
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  );

  it('compares a sitemap entry in a group whose first page hands over links alone', async () => {
    const root = mkdtempSync(join(tmpdir(), 'duxt-shard-analysis-'));
    try {
      const { pages } = await analysedGeneration(root);
      const plan = planOf(pages);
      const shards = join(root, 'shards');
      renderEverything(shards, plan, pages);
      const lines: AnalysedPage[] = [];
      for (const { path, html } of pages)
        lines.push([
          path,
          hashBytes(html),
          {
            links: await extractPayload(html),
            ...(path !== '/other' && { sitemap: { loc: '/elsewhere' } })
          }
        ]);
      stageAnalysis(shards, lines);
      const { sitemap } = await assemble(
        root,
        join(root, 'result'),
        plan,
        shards
      );
      expect(Object.fromEntries(sitemap)).toEqual({
        '/other': { reused: false, entry: { loc: '/other' } },
        '/source': { reused: false, entry: { loc: '/source' } },
        '/target': { reused: false, entry: { loc: '/target' } }
      });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it.each([
    [
      'after',
      (page) => {
        ((page._sitemap!.images ??= []) as object[]).push(extraImage);
      }
    ],
    [
      'before',
      (page) => {
        // Nothing could copy the function.
        const images = [extraImage];
        page._sitemap = { loc: page.route, images, later: () => images };
      }
    ]
  ] satisfies ['before' | 'after', SitemapHook][])(
    'adds to a sitemap entry once in every build, with a hook %s the module',
    async (place, add) => {
      const root = mkdtempSync(join(tmpdir(), 'duxt-page-analysis-'));
      try {
        const pages = (await analysedGeneration(root)).pages.map((page) => ({
          ...page,
          html: page.html.replace('</html>', `<img src="${page.path}.png">$&`)
        }));
        // Every build compares this page, and nothing there tells of the hook.
        const sample = '/other';
        const hooks = {
          [place]: (page) => {
            if (page.route !== sample) add(page);
          }
        } as Record<typeof place, SitemapHook>;
        let cache: string | undefined;
        for (const name of ['first', 'second', 'third']) {
          const build = join(root, name);
          const shards = join(build, 'shards');
          const plan = planOf(pages);
          if (cache)
            renderWithCache(build, shards, plan, pages, cache, [sample]);
          else {
            renderEverything(shards, plan, pages);
            const lines: AnalysedPage[] = [];
            for (const { path, html } of pages)
              // The first build reads the third page itself.
              if (path !== '/source')
                lines.push([
                  path,
                  hashBytes(html),
                  {
                    links: await extractPayload(html),
                    sitemap: await sitemapEntry(path, html)
                  }
                ]);
            stageAnalysis(shards, lines);
          }
          const result = join(build, 'result');
          const { sitemap } = await assemble(
            build,
            result,
            plan,
            shards,
            cache,
            hooks
          );
          const own = (path: string) => ({
            loc: `https://docs.example${path}.png`
          });
          const added = {
            ...(place === 'before' && { later: expect.any(Function) })
          };
          // What another hook has begun does not come from these bytes alone.
          const kept = place === 'after';
          expect(Object.fromEntries(sitemap), name).toEqual({
            [sample]: {
              reused: false,
              entry: { loc: sample, images: [own(sample)] }
            },
            '/source': {
              reused: kept && Boolean(cache),
              entry: {
                loc: '/source',
                images: [own('/source'), extraImage],
                ...added
              }
            },
            '/target': {
              reused: kept,
              entry: {
                loc: '/target',
                images: [own('/target'), extraImage],
                ...added
              }
            }
          });
          cache = join(build, 'cache');
          stagePageCache(result, cache);
        }
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  );

  it('reuses the stored analysis of an unchanged page and nothing without a sample', async () => {
    const root = mkdtempSync(join(tmpdir(), 'duxt-page-analysis-'));
    try {
      // The fixture's checker hook is the installed one's, line for line.
      expect(checkerSource).toContain('const known = ctx.duxtAnalysis;');
      expect(checkerSource).toContain(
        'linkMap[route] = known?.links ?? await extractPayload(ctx.contents);'
      );
      const { cache, pages } = await analysedGeneration(root);
      const plan = planOf(pages);
      const shards = join(root, 'next-shards');
      renderWithCache(root, shards, plan, pages, cache, ['/other']);
      const { checked, written } = await assemble(
        root,
        join(root, 'next'),
        plan,
        shards,
        cache
      );
      expect(written).toEqual(['/other', '/source', '/target']);
      expect(
        [...checked].map(([route, { reused }]) => [route, reused]).sort()
      ).toEqual([
        ['/other', false],
        ['/source', true],
        ['/target', true]
      ]);
      expect(checked.get('/source')!.payload.links).toEqual([
        { role: '', link: '/target', textContent: 'Target' }
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('carries a transform written before the first rendered page into the finished shard', async () => {
    const root = mkdtempSync(join(tmpdir(), 'duxt-transform-handoff-'));
    const result = join(root, 'result');
    const hooks = new Map<string, (...args: unknown[]) => unknown>();
    const nuxt = {
      hook: (name: string, handler: (...args: unknown[]) => unknown) =>
        hooks.set(name, handler)
    } as unknown as Parameters<typeof setupSplitPrerender>[0];
    const exchangeKey = Symbol.for('duxt.workerTransformExchange');
    const nitro = {
      options: { output: { publicDir: join(result, 'public') } },
      hooks: { afterEach() {}, beforeEach() {}, hook() {} },
      [exchangeKey]: undefined as
        | { output: string; ready?: Promise<void> }
        | undefined
    };
    try {
      setupSplitPrerender(
        nuxt,
        {
          operation: 'render',
          plan: join(root, 'plan'),
          part: 1,
          parts: 1,
          output: result
        },
        {
          version: 1,
          buildId: 'a'.repeat(64),
          clientAssets: 'b'.repeat(64),
          parts: 1,
          preset: 'cloudflare-module',
          routes: []
        },
        result,
        root,
        new Error('render complete')
      );
      hooks.get('nitro:init')!(nitro);
      writeFileSync(nitro[exchangeKey]!.output, 'verified transform');
      mkdirSync(result);
      writeFileSync(join(result, 'part.json'), '{}');
      await hooks.get('close')!();
      expect(readFileSync(join(result, 'worker-transforms.json'), 'utf8')).toBe(
        'verified transform'
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('keeps routes in order while moving the boundary after an expensive page', () => {
    const paths = ['/costly', '/a', '/b', '/c'];
    expect(
      planShards(paths, { parts: 2 }, new Map(), new Set()).routes.map(
        ({ owner }) => owner
      )
    ).toEqual([1, 1, 2, 2]);
    const measured = new Map([
      ['/costly', 90],
      ['/a', 30],
      ['/b', 30]
    ]);
    expect(planShards(paths, { parts: 2 }, measured, new Set()).routes).toEqual(
      [
        { path: '/costly', owner: 1, cost: 90 },
        { path: '/a', owner: 2, cost: 30 },
        { path: '/b', owner: 2, cost: 30 },
        { path: '/c', owner: 2, cost: 30 }
      ]
    );
  });

  it('restores a parse snapshot with committed WAL data, and skips unreadable cache input', () => {
    const root = mkdtempSync(join(tmpdir(), 'duxt-parse-cache-'));
    const databasePath = join(root, 'content');
    const database = new DatabaseSync(databasePath);
    try {
      database.exec(
        'PRAGMA journal_mode = WAL; CREATE TABLE _development_cache (id TEXT, value TEXT);'
      );
      database
        .prepare('INSERT INTO _development_cache VALUES (?, ?)')
        .run('docs/guide.md', '{"title":"Guide"}');
      const snapshot = join(root, 'snapshot');
      snapshotParseCache(databasePath, snapshot);
      const target = join(root, 'copy');
      restoreParseCache(snapshot, target);
      const restored = new DatabaseSync(target, { readOnly: true });
      try {
        expect(
          restored.prepare('SELECT * FROM _development_cache').get()
        ).toEqual({
          id: 'docs/guide.md',
          value: '{"title":"Guide"}'
        });
      } finally {
        restored.close();
      }
      writeFileSync(join(root, 'corrupt'), 'not SQLite');
      restoreParseCache(join(root, 'corrupt'), target);
      expect(() =>
        restoreParseCache(join(root, 'corrupt'), join(root, 'unused'))
      ).not.toThrow();
      expect(() => readFileSync(join(root, 'unused'))).toThrow(/ENOENT/);
    } finally {
      database.close();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('parses a split build into a database of its own, and on from a snapshot', () => {
    const root = mkdtempSync(join(tmpdir(), 'duxt-parse-cache-'));
    const ordinary = join(root, '.data/content/contents.sqlite');
    const write = (path: string, parser: string) => {
      mkdirSync(dirname(path), { recursive: true });
      const database = new DatabaseSync(path);
      database.exec(
        `CREATE TABLE _development_cache (id TEXT, value TEXT); INSERT INTO _development_cache VALUES ('docs/guide.md', '{"parser":"${parser}"}')`
      );
      database.close();
    };
    const parser = (path: string) => {
      const database = new DatabaseSync(path, { readOnly: true });
      const row = database
        .prepare(
          "SELECT json_extract(value, '$.parser') AS parser FROM _development_cache"
        )
        .get();
      database.close();
      return row?.parser;
    };
    const split = (
      localDatabase?: object,
      snapshot = join(root, 'snapshot')
    ) => {
      const content = { _localDatabase: localDatabase };
      const path = separateParseCache(
        { options: { rootDir: root, content } } as unknown as Nuxt,
        snapshot
      );
      return { path, content };
    };
    try {
      write(ordinary, 'ordinary');
      write(join(root, 'snapshot'), 'split');
      const { path, content } = split();
      expect(path).toBe(`${ordinary}.prerender`);
      expect(content._localDatabase).toEqual({
        type: 'sqlite',
        filename: path
      });
      expect(parser(path!)).toBe('split');
      expect(parser(ordinary)).toBe('ordinary');

      // Without a snapshot it goes on with what the last split build left.
      expect(split(undefined, join(root, 'missing')).path).toBe(path);
      expect(parser(path!)).toBe('split');

      const named = { type: 'sqlite', filename: 'own.sqlite' };
      expect(split(named).path).toBe(join(root, 'own.sqlite.prerender'));
      const memory = { type: 'sqlite', filename: ':memory:' };
      expect(split(memory)).toEqual({
        path: undefined,
        content: { _localDatabase: memory }
      });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it.each(['wal', 'delete'])(
    'puts a named parse snapshot over the database of a build killed in journal mode %s, and a damaged one over nothing',
    (mode) => {
      const root = mkdtempSync(join(tmpdir(), 'duxt-parse-cache-'));
      const beside = ['', '-journal', '-wal', '-shm'];
      const write = (path: string, parser: string) => {
        const database = new DatabaseSync(path);
        // A small page cache: a long write reaches the file before its commit.
        database.exec(
          `PRAGMA journal_mode = ${mode}; PRAGMA cache_size = 8; CREATE TABLE _development_cache (id TEXT, value TEXT);`
        );
        const insert = database.prepare(
          'INSERT INTO _development_cache VALUES (?, ?)'
        );
        for (let page = 0; page < 200; page++)
          insert.run(
            `docs/${page}.md`,
            JSON.stringify({ parser, text: 'x'.repeat(2_000) })
          );
        return database;
      };
      /** How many pages of which parser a build finds in this database. */
      const parsers = (path: string) => {
        const database = new DatabaseSync(path);
        try {
          return Object.fromEntries(
            database
              .prepare(
                "SELECT json_extract(value, '$.parser') AS parser, count(*) AS pages FROM _development_cache GROUP BY 1"
              )
              .all()
              .map(({ parser, pages }) => [parser, pages])
          );
        } finally {
          database.close();
        }
      };
      try {
        const snapshot = join(root, 'snapshot');
        const named = write(join(root, 'named'), 'named');
        named.close();
        snapshotParseCache(join(root, 'named'), snapshot);
        const bytes = readFileSync(snapshot);

        // Copied in the middle of a write, which is what a killed build leaves.
        const killed = join(root, 'killed');
        const writing = write(killed, 'older');
        writing.exec(
          `BEGIN; UPDATE _development_cache SET value = replace(value, 'older', 'half')`
        );
        const arrive = (name: string) => {
          const path = join(root, name);
          for (const suffix of beside)
            if (existsSync(killed + suffix))
              copyFileSync(killed + suffix, path + suffix);
          return path;
        };
        const untouched = arrive('untouched');
        const merelyCopied = arrive('merely-copied');
        const target = arrive('target');
        writing.exec('ROLLBACK');
        writing.close();

        writeFileSync(join(root, 'damaged'), 'not SQLite');
        for (const unusable of ['damaged', 'missing'])
          restoreParseCache(join(root, unusable), untouched);
        expect(parsers(untouched)).toEqual({ older: 200 });

        // SQLite replays what lies beside a database, whoever wrote the file.
        copyFileSync(snapshot, merelyCopied);
        expect(parsers(merelyCopied)).toHaveProperty('older');

        restoreParseCache(snapshot, target);
        expect(parsers(target)).toEqual({ named: 200 });
        expect(readFileSync(snapshot).equals(bytes)).toBe(true);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  );

  it('reuses unchanged pages, requires a fresh sample per group, and rejects changed sample bytes', () => {
    const root = mkdtempSync(join(tmpdir(), 'duxt-page-cache-'));
    const output = join(root, 'output');
    const cache = join(root, 'cache');
    const marker = join(root, 'difference');
    const plan: PrerenderPlan = {
      version: 1,
      buildId: 'a'.repeat(64),
      clientAssets: 'b'.repeat(64),
      preset: 'cloudflare-module',
      parts: 1,
      routes: [
        { path: '/first', owner: 1, group: 'en', input: 'c'.repeat(64) },
        { path: '/second', owner: 1, group: 'en', input: 'd'.repeat(64) },
        { path: '/de/guide', owner: 1, group: 'de', input: 'e'.repeat(64) }
      ]
    };
    const files = plan.routes.map(({ path }): PrerenderFile => {
      const fileName = path.slice(1) + '/index.html';
      const file = join(output, 'public', fileName);
      mkdirSync(dirname(file), { recursive: true });
      const html = `<html>${path}</html>`;
      writeFileSync(file, html);
      return {
        route: path,
        fileName,
        hash: hashBytes(html),
        contentType: 'text/html',
        assets: []
      };
    });

    try {
      writePageCacheReceipt(output, plan, files);
      stagePageCache(output, cache);
      samplePageCache(plan, cache, 'a completed workflow attempt');
      const { reuse, sample } = takeCachedPages(plan, 1, cache);
      expect(sample.size).toBe(2);
      expect(sample.has('/de/guide')).toBe(true);
      expect(reuse.size).toBe(1);

      const current = new Map(files.map((file) => [file.route, file]));
      expect(() => verifyCachedSamples(sample, current, marker)).not.toThrow();
      current.set('/de/guide', {
        ...current.get('/de/guide')!,
        hash: hashBytes('changed bytes')
      });
      expect(() => verifyCachedSamples(sample, current, marker)).toThrow(
        'fresh output for /de/guide'
      );
      expect(readFileSync(marker, 'utf8')).toBe('/de/guide\n');

      const reused = plan.routes.find(({ path }) => reuse.has(path))!;
      reused.input = hashBytes('edited page input');
      expect(takeCachedPages(plan, 1, cache).reuse.size).toBe(0);
      writeFileSync(join(cache, 'public/de/guide/index.html'), 'corrupt');
      const afterCacheLoss = takeCachedPages(plan, 1, cache);
      expect(afterCacheLoss.reuse.has('/de/guide')).toBe(false);
      expect(afterCacheLoss.sample.get('/de/guide')).toBe(
        sample.get('/de/guide')
      );
      expect(takeCachedPages(plan, 1).sample).toEqual(sample);
      expect(() =>
        verifyCachedSamples(afterCacheLoss.sample, current, marker)
      ).toThrow('fresh output for /de/guide');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
