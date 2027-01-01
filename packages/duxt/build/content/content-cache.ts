import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  rmSync
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Nuxt } from '@nuxt/schema';
import { isNavigationMeta } from './navigation-meta';

/**
 * Every parsed page, out of Content's own cache.
 *
 * The one place the build can see what Content actually produced. NOT the
 * `content:file:afterParse` hook, which was the obvious choice and is the wrong
 * one: Content skips the parse for every file whose checksum is unchanged, so
 * on the second build that hook fires for nothing and a validator built on it
 * reports an empty site. The cache holds the parsed document either way, remote
 * sources included — Content downloads a repository into `.data/content/` and
 * nothing else on disk describes what came back.
 *
 * Returns undefined rather than an empty list when there is no cache to read.
 * A `nuxt prepare` run parses nothing, and "no pages" there is not a finding.
 */
export interface CachedPage {
  /** Exact parse-cache key, independent of a transform's content id. */
  cacheId?: string;
  collection: string;
  path: string;
  file: string;
  content: Record<string, unknown>;
}

/**
 * Where Content keeps its parse cache.
 *
 * Read from the runtime config where Content has already put it there, and
 * from Content's own default where it has not — which is the case for anything
 * running before Content's setup, `enableWriteAheadLog` included.
 */
function cacheFile(nuxt: Nuxt): string {
  const configured = (
    nuxt.options.runtimeConfig as {
      content?: { localDatabase?: { filename?: string } };
    }
  ).content?.localDatabase?.filename;

  return configured && existsSync(configured)
    ? configured
    : join(nuxt.options.rootDir, '.data/content/contents.sqlite');
}

const sharedPages = Symbol.for('duxt.sharedContentPages');
type Sharing = Nuxt & { [sharedPages]?: Map<string, CachedPage[]> };

/**
 * Keep the pages for the readers that ask to share them.
 *
 * Every step of a split build runs the whole build up to its first page. On
 * duxt.app that reads this cache nine times, about two seconds each with the
 * garbage collection. Its 19,000 pages take 800 MB of heap, so each call lets
 * go of what was read so far, and `false` ends the sharing.
 */
export function shareContentCache(nuxt: Nuxt, share = true) {
  (nuxt as Sharing)[sharedPages] = share ? new Map() : undefined;
}

/**
 * The pages of these collections, as objects of the caller's own.
 *
 * A caller that leaves them as they are can say `shared`. While
 * `shareContentCache` is on, it gets the objects an earlier reader parsed.
 */
export function readContentCache(
  nuxt: Nuxt,
  collections: Iterable<string>,
  includeNavigation = false,
  { shared = false } = {}
): CachedPage[] | undefined {
  const file = cacheFile(nuxt);
  const pages = shared ? (nuxt as Sharing)[sharedPages] : undefined;
  if (!pages) return readContentCacheAt(file, collections, includeNavigation);

  const names = new Set(collections);
  const missing = [...names].filter((name) => !pages.has(name));
  if (missing.length) {
    const read = readContentCacheAt(file, missing, true, true);
    if (!read) return undefined;
    for (const name of missing) pages.set(name, []);
    for (const page of read) pages.get(page.collection)!.push(page);
  }
  // In the order of the ids, as one read of all these collections has them.
  return [...names]
    .sort((a, b) => (`${a}/` < `${b}/` ? -1 : 1))
    .flatMap((name) => pages.get(name)!)
    .filter(({ path }) => includeNavigation || !isNavigationMeta(path));
}

/** Content's default location for that cache, for a reader with no Nuxt. */
export const contentCacheFile = (rootDir: string) =>
  join(rootDir, '.data/content/contents.sqlite');

/**
 * One digest over every parsed row, or undefined without a cache to read.
 *
 * Content's checksum covers a file's text, its collection and the ref it was
 * read at, so a cache with this digest holds the same pages.
 */
export function contentCacheIdentity(file: string): string | undefined {
  if (!existsSync(file)) return undefined;

  const digest = createHash('sha256');
  const database = new DatabaseSync(file, { readOnly: true, timeout: 15_000 });
  try {
    for (const { id, checksum } of database
      .prepare('SELECT id, checksum FROM _development_cache ORDER BY id')
      .iterate())
      digest.update(`${id}\0${checksum}\n`);
    return digest.digest('hex');
  } catch {
    return undefined;
  } finally {
    database.close();
  }
}

/**
 * The same read, addressed by FILE rather than by a Nuxt instance.
 *
 * Split out for `report.ts`, which runs as a command beside the build rather
 * than inside it and has no `nuxt` to be handed. Everything below was already
 * a function of the path alone; only the path was not reachable.
 *
 * Most callers want nearly every row. A shared read asks for the collections it
 * lacks, often a single one, and has the database leave out all other rows.
 */
export function readContentCacheAt(
  file: string,
  collections: Iterable<string>,
  includeNavigation = false,
  onlyTheirRows = false
): CachedPage[] | undefined {
  if (!existsSync(file)) return undefined;

  const names = new Set(collections);
  const pages: CachedPage[] = [];

  /**
   * WAIT for Content rather than failing next to it.
   *
   * SQLite's default journal mode locks the whole FILE while a writer holds it,
   * so a reader gets SQLITE_BUSY immediately — `readOnly` does not help, it is
   * the writer that excludes us. Content writes its parse cache from a
   * `Promise.all` over the collections, and the build's own hooks read that
   * cache; with a handful of files the write is over before anyone reads, and
   * at six hundred it is not. The result was `database is locked` from
   * whichever module read first, on a site whose only sin was having enough
   * pages.
   *
   * A busy timeout turns the race into a wait: the reader retries internally
   * until the writer commits. Fifteen seconds is far longer than a parse pass
   * needs and still fails loudly if something genuinely holds the file — a
   * stray dev server, say.
   */
  const database = new DatabaseSync(file, {
    readOnly: true,
    timeout: 15_000
  });

  /**
   * The files the LAST PARSE still had, per collection.
   *
   * The parse cache never forgets a file: Content removes a row only when its
   * dev watcher sees the file go, and a build never does. So a page that was
   * moved or deleted stays in it — a hundred of them in this repository's own
   * cache when this was written — and every reader here saw it as a live
   * page: its `redirectFrom` became a rule, `duxt report` counted it and a
   * content pack shipped it. Content's own collection tables are rebuilt from
   * the files that exist on every parse and share the cache's ids, so they say
   * which rows are current. A collection without a table yet is read as
   * before.
   */
  const current = new Map<string, Set<string> | undefined>();
  const currentIds = (collection: string) => {
    if (!current.has(collection)) {
      let ids: Set<string> | undefined;
      try {
        ids = new Set(
          (
            database
              .prepare(`SELECT id FROM "_content_${collection}"`)
              .all() as { id: string }[]
          ).map((row) => row.id)
        );
      } catch {
        ids = undefined;
      }
      current.set(collection, ids);
    }
    return current.get(collection);
  };

  try {
    // Content stores a page when its parse ends, so every build leaves the rows
    // in another order. Where two pages claim one address, the first has it.
    const rows = (
      onlyTheirRows
        ? database
            .prepare(
              `SELECT id, value FROM _development_cache
               WHERE substr(id, 1, instr(id || '/', '/') - 1)
                 IN (SELECT value FROM json_each(?))
               ORDER BY id`
            )
            .all(JSON.stringify([...names]))
        : database
            .prepare('SELECT id, value FROM _development_cache ORDER BY id')
            .all()
    ) as { id: string; value: string }[];

    for (const row of rows) {
      const collection = row.id.split('/')[0] ?? '';
      // The cache carries a version marker and, after a config change, rows of
      // collections that no longer exist.
      if (!names.has(collection)) continue;
      if (currentIds(collection)?.has(row.id) === false) continue;

      let content: Record<string, unknown>;
      try {
        content = JSON.parse(row.value) as Record<string, unknown>;
      } catch {
        continue;
      }

      const path = typeof content.path === 'string' ? content.path : undefined;
      if (!path) continue;
      // A folder's `.navigation.yml` is a row, not a page (#223): no reader
      // of this cache — redirects, search records, validation, the report —
      // has a use for it. Content's dumps still carry it to the database.
      if (!includeNavigation && isNavigationMeta(path)) continue;

      pages.push({
        cacheId: row.id,
        collection,
        path,
        file: typeof content.id === 'string' ? content.id : row.id,
        content
      });
    }
  } finally {
    database.close();
  }

  return pages;
}

/** Reparse only rows whose cached Git metadata cannot describe this pack. */
export function invalidateContentCache(
  nuxt: Nuxt,
  ids: readonly string[]
): void {
  if (!ids.length) return;
  const database = new DatabaseSync(cacheFile(nuxt), { timeout: 15_000 });
  try {
    database.exec('BEGIN');
    const remove = database.prepare(
      'DELETE FROM _development_cache WHERE id = ?'
    );
    for (const id of new Set(ids)) remove.run(id);
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  } finally {
    database.close();
  }
}

/**
 * Put Content's cache database into WAL mode, before Content opens it.
 *
 * The failure this removes: a `nuxt build` the kernel or a Ctrl-C left behind
 * keeps `contents.sqlite` open, and every following build then fails with
 * `database is locked` — a message naming neither the process nor the file.
 * The busy timeout above covers the layer's own reader; Content's cache WRITER
 * has no such patience, and a build cannot ask it for any.
 *
 * SQLite's default rollback journal locks the whole FILE while a writer holds
 * it, so any reader is excluded outright. Write-ahead logging lets readers and
 * one writer coexist, which is the actual shape of a build: Content writing the
 * parse cache while this layer's modules read it. Measured on this repo's own
 * site while translating — 237 lock errors went to zero.
 *
 * The mode lives in the FILE HEADER, not in a connection, so setting it once
 * holds for every process that opens the file afterwards — Content's included,
 * which is why this can be done from a module and does not need a patch.
 *
 * Creates the file when it is not there yet, so a first build gets WAL too.
 * Safe: Content opens the path either way and probes for its cache table with
 * a `SELECT` in a try/catch, so an empty database is the same to it as no file.
 *
 * Best-effort throughout. A database that cannot be opened, a filesystem that
 * does not support WAL (a network mount is the usual one) and a read-only
 * checkout each leave the build exactly as it was before this ran.
 */
export function enableWriteAheadLog(nuxt: Nuxt): 'wal' | 'skipped' {
  const file = cacheFile(nuxt);

  /**
   * NEVER CREATE THE FILE. `new DatabaseSync` on a missing path writes an empty
   * 4 kB database, and Content then finds a file where it expected none and
   * never creates its schema — every query afterwards dies with `no such table:
   * _development_cache`.
   *
   * Invisible on any machine that has built once, because the file is there by
   * then; it only bites a FRESH checkout, which is to say CI and every new
   * contributor. Skipping here costs the first build its WAL and nothing else:
   * that build has no cache to read anyway, and the second one finds the file
   * and switches it over.
   */
  if (!existsSync(file)) return 'skipped';

  try {
    mkdirSync(dirname(file), { recursive: true });

    const database = new DatabaseSync(file, { timeout: 15_000 });

    try {
      const [row] = database.prepare('PRAGMA journal_mode = WAL').all() as {
        journal_mode?: string;
      }[];

      return row?.journal_mode?.toLowerCase() === 'wal' ? 'wal' : 'skipped';
    } finally {
      database.close();
    }
  } catch {
    // Nothing here is worth failing a build over: the busy timeout on the
    // reader is what this improves upon, not what it replaces.
    return 'skipped';
  }
}

/**
 * Give a split build a parse cache of its own, so that a snapshot of it never
 * replaces the one of the ordinary builds beside it.
 *
 * @returns Its path, or nothing for a cache that is no file.
 */
export function separateParseCache(nuxt: Nuxt, snapshot: string) {
  const content = nuxt.options.content;
  if (!content) return;
  const database = content._localDatabase ?? { type: 'sqlite' as const };
  if (database.type !== 'sqlite') return;
  const filename = database.filename ?? '.data/content/contents.sqlite';
  if (filename === ':memory:') return;
  const path = resolve(nuxt.options.rootDir, `${filename}.prerender`);
  content._localDatabase = { ...database, filename: path };
  restoreParseCache(snapshot, path);
  return path;
}

/**
 * Parse on from a snapshot, in place of whatever database is there.
 *
 * The caller names the snapshot because it knows which parser wrote it. A
 * database that arrived some other way, out of a CI cache of the downloads
 * say, must not outrank it.
 */
export function restoreParseCache(from: string, to: string) {
  if (!validParseCache(from)) return;
  mkdirSync(dirname(to), { recursive: true });
  // SQLite would replay what an interrupted build left beside the old database
  // onto the new one: the rollback journal as well as the write-ahead log.
  for (const sidecar of ['-journal', '-wal', '-shm'])
    rmSync(to + sidecar, { force: true });
  copyFileSync(from, to);
}

export function snapshotParseCache(from: string, to: string) {
  if (!existsSync(from)) return;
  const database = new DatabaseSync(from, { timeout: 15_000 });
  try {
    // Include committed WAL data without moving either the live DB or its sidecars.
    database.prepare('VACUUM INTO ?').run(to);
  } finally {
    database.close();
  }
}

function validParseCache(path: string) {
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) return false;
  try {
    const database = new DatabaseSync(path, {
      readOnly: true,
      timeout: 15_000
    });
    try {
      return (
        database.prepare('PRAGMA quick_check').get()?.quick_check === 'ok' &&
        !database
          .prepare(
            "SELECT 1 FROM _development_cache WHERE id != '__DATABASE_VERSION__' AND CASE WHEN json_valid(value) THEN json_type(value) != 'object' ELSE 1 END LIMIT 1"
          )
          .get()
      );
    } finally {
      database.close();
    }
  } catch {
    return false;
  }
}
