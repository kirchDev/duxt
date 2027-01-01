import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { resolveSources } from '@kirchdev/duxt/sources-resolve';
import type { Nuxt } from 'nuxt/schema';
import { expect, it } from 'vitest';
import {
  contentCacheFile,
  readContentCache,
  shareContentCache
} from '../../duxt/build/content/content-cache';
import duxtWiki from '../module';

function freeze(value: unknown) {
  if (!value || typeof value !== 'object') return;
  for (const child of Object.values(Object.freeze(value))) freeze(child);
}

it('takes the pages a split build shares and leaves them as they are', () => {
  const root = mkdtempSync(join(tmpdir(), 'duxt-wiki-shared-'));
  try {
    const sources = resolveSources([{ path: 'docs', slug: 'wiki' }]);
    const { collection } = sources[0]!;
    const cache = contentCacheFile(root);
    mkdirSync(dirname(cache), { recursive: true });
    const database = new DatabaseSync(cache);
    database.exec('CREATE TABLE _development_cache (id TEXT, value TEXT)');
    const page = (name: string, links: object[], body: unknown[]) =>
      database.prepare('INSERT INTO _development_cache VALUES (?, ?)').run(
        `${collection}/${name}.md`,
        JSON.stringify({
          id: `${collection}/${name}.md`,
          path: `/wiki/${name}`,
          title: name,
          type: 'article',
          links,
          categories: [' Pages '],
          aliases: [],
          body: { type: 'minimark', value: body }
        })
      );
    page('a', [{ kind: 'wiki', target: 'Missing' }], [['p', {}, 'Text']]);
    page('b', [{ kind: 'wiki', target: 'a' }], [['h2', { id: 'b' }, 'B']]);
    database.close();
    // Without it the module writes no notes for `duxt report`.
    mkdirSync(join(root, '.data/duxt'), { recursive: true });
    writeFileSync(join(root, '.data/duxt/build-layers.json'), '{}');

    const hooks = new Map<string, (...args: unknown[]) => unknown>();
    const nuxt = {
      options: {
        rootDir: root,
        runtimeConfig: {},
        appConfig: { duxt: { resolvedSources: sources } }
      },
      hook: (name: string, listener: () => unknown) => hooks.set(name, listener)
    } as unknown as Nuxt;
    duxtWiki({}, nuxt);

    shareContentCache(nuxt);
    freeze(readContentCache(nuxt, [collection], false, { shared: true }));
    // The module would find no pages if it read them again.
    rmSync(cache);
    hooks.get('app:templates')!();

    const nitro = { options: { prerender: { routes: [] as string[] } } };
    hooks.get('nitro:build:before')!(nitro);
    expect(nitro.options.prerender.routes).toEqual(['/wiki/wanted']);
    expect(existsSync(join(root, '.data/duxt/report-notes.json'))).toBe(true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
