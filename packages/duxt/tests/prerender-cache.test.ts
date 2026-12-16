import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { setupSplitPrerender } from '../build/prerender/build';
import {
  samplePageCache,
  stagePageCache,
  takeCachedPages,
  verifyCachedSamples,
  writePageCacheReceipt
} from '../build/prerender/page-cache';
import {
  restoreParseCache,
  snapshotParseCache
} from '../build/content/content-cache';
import {
  hashBytes,
  planShards,
  type PrerenderFile,
  type PrerenderPlan
} from '../build/prerender/plan';

describe('split prerender performance', () => {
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
