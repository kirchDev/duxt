import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import {
  MAX_STATEMENT_BYTES,
  splitLongStatements
} from '../build/content/content-statements';

const CREATE =
  'CREATE TABLE IF NOT EXISTS _content_docs (id TEXT PRIMARY KEY, "title" VARCHAR, "body" TEXT, "navigation" BOOLEAN DEFAULT true, "rawbody" VARCHAR, "__hash__" TEXT UNIQUE); -- structure';
const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;
const row = (id: string, body: string, raw: string, hash: string, tag = hash) =>
  `INSERT INTO _content_docs VALUES (${quote(id)}, 'A, b', ${quote(body)}, true, ${quote(raw)}, '${hash}'); -- ${tag}`;
const manifest = (...rows: string[]) => ({
  checksum: { docs: 'v3--abc' },
  dump: {
    docs: [
      "INSERT INTO _content_info VALUES ('checksum_docs', 'v3--abc', 's', false, 'x'); -- meta",
      CREATE,
      ...rows,
      "UPDATE _content_info SET ready = true WHERE id = 'checksum_docs'; -- meta"
    ]
  }
});

/** Runs a dump the way D1 does: a statement over the limit is refused. */
function load(dump: string[]) {
  const db = new DatabaseSync(':memory:');
  for (const line of dump) {
    if (line.endsWith(' -- meta')) continue;
    const sql = line.slice(0, line.lastIndexOf(' -- '));
    if (Buffer.byteLength(sql) >= MAX_STATEMENT_BYTES) continue;
    db.prepare(sql).run();
  }
  return db.prepare('SELECT * FROM _content_docs ORDER BY id').all();
}

describe('splitLongStatements', () => {
  // Quotes, commas, and characters of two, three and four bytes.
  const text = (length: number) =>
    "it's, (a) 'quoted'' ü – 😀 \\ \"json\"; ".repeat(length / 40);

  it('keeps a page whose body and Markdown are both long', () => {
    // What Content writes: the body cut once, the Markdown left whole.
    const body = text(80_000);
    const raw = text(50_000);
    const cut = body.indexOf('😀', 60_000);
    const site = manifest(
      row('a.md', 'short', 'short', 'A'),
      row('b.md', body.slice(0, cut), raw, `B-${cut}`, 'B'),
      `UPDATE _content_docs SET body = CONCAT(body, ${quote(body.slice(cut))}), "__hash__" = 'B' WHERE id = 'b.md' AND "__hash__" = 'B-${cut}'; -- B`
    );
    expect(load(site.dump.docs)).toHaveLength(1);

    expect(splitLongStatements(site)).toEqual(['docs']);
    expect(load(site.dump.docs)).toEqual([
      expect.objectContaining({ id: 'a.md', __hash__: 'A' }),
      {
        id: 'b.md',
        title: 'A, b',
        body,
        navigation: 1,
        rawbody: raw,
        __hash__: 'B'
      }
    ]);
    for (const line of site.dump.docs)
      expect(Buffer.byteLength(line)).toBeLessThan(MAX_STATEMENT_BYTES);
  });

  it('splits one value into as many statements as it needs', () => {
    const raw = text(300_000);
    const site = manifest(row('a.md', 'short', raw, 'A'));
    splitLongStatements(site);
    expect(load(site.dump.docs)).toEqual([
      expect.objectContaining({ rawbody: raw, body: 'short', __hash__: 'A' })
    ]);
  });

  it('changes the checksum, so an incomplete database imports again', () => {
    const site = manifest(row('a.md', text(80_000), text(80_000), 'A'));
    splitLongStatements(site);
    expect(site.checksum.docs).toBe('v3--abc-split');
    expect(site.dump.docs[0]).toContain("'v3--abc-split'");
  });

  it('leaves a collection of ordinary pages untouched', () => {
    const site = manifest(row('a.md', text(40_000), text(20_000), 'A'));
    const before = structuredClone(site);
    expect(splitLongStatements(site)).toEqual([]);
    expect(site).toEqual(before);
  });
});
