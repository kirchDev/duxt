import { createHash } from 'node:crypto';
import {
  closeSync,
  linkSync,
  mkdtempSync,
  openSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { open } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const schema =
  'CREATE TABLE _development_cache (id TEXT PRIMARY KEY, "checksum" VARCHAR, "value" VARCHAR, "__hash__" TEXT UNIQUE)';
const version = '__DATABASE_VERSION__';
const edition =
  /^docs(?:_(?:de|es|fr|pt))?_(\d+)_(\d+)_x\/\1\.\2\.x\/.+\.(?:md|yml)$/;

// The documentation media hook resolves image URLs against files in the
// checkout. A moved tag can change those files without changing the Markdown.
function images(node: unknown): boolean {
  if (Array.isArray(node))
    return (
      ['img', 'prose-img', 'ProseImg'].includes(node[0]) || node.some(images)
    );
  return !!node && typeof node === 'object' && Object.values(node).some(images);
}

function eligible(fields: unknown): fields is [string, string, string, string] {
  if (
    !Array.isArray(fields) ||
    fields.length !== 4 ||
    !fields.every((v) => typeof v === 'string')
  )
    throw new Error('Invalid Content row');
  const [id, checksum, value, hash] = fields;
  if (!/^[\w-]{43}$/.test(hash)) throw new Error('Invalid Content hash');
  if (id === version && value === 'v3.5.0' && checksum === value) return true;
  if (
    !edition.test(id) ||
    id.includes('..') ||
    !/^[a-f0-9]{32}$/.test(checksum)
  )
    return false;
  const record = JSON.parse(value);
  return (
    record.id === id &&
    !Object.hasOwn(record.__metadata ?? {}, 'duxtHistory') &&
    !images(record.body)
  );
}

// No database pages, checkout paths, Git history, other collections or generated SQL
// cross this boundary. Content still checks the checksum of each source itself.
export function save(db: string, file: string, source: string) {
  const input = new DatabaseSync(db, { readOnly: true });
  const out = openSync(file, 'wx');
  try {
    input.exec('PRAGMA trusted_schema = OFF');
    const table = input
      .prepare(
        "SELECT sql FROM sqlite_schema WHERE name = '_development_cache' AND type = 'table'"
      )
      .get();
    if (table?.sql !== schema) throw new Error('Unknown Content cache schema');
    const digest = createHash('sha256');
    let rows = 0;
    let metadata = false;
    for (const { id, checksum, value, __hash__ } of input
      .prepare('SELECT * FROM _development_cache ORDER BY id')
      .iterate()) {
      if (id !== version && (typeof id !== 'string' || !edition.test(id)))
        continue;
      const fields = [id, checksum, value, __hash__];
      if (!eligible(fields)) continue;
      if (id === version) metadata = true;
      const line = JSON.stringify(fields) + '\n';
      writeFileSync(out, line);
      digest.update(line);
      rows++;
    }
    if (!metadata || rows < 2) throw new Error('No editions to save');
    writeFileSync(
      out,
      JSON.stringify({ source, rows, sha256: digest.digest('hex') }) + '\n'
    );
    return rows - 1;
  } finally {
    input.close();
    closeSync(out);
  }
}

// A partial download cannot replace a cold build. Install a new database only
// after its last line, identity, schema and uniqueness constraints all agree.
export async function restore(db: string, file: string, source: string) {
  const folder = mkdtempSync(join(dirname(db), 'editions-'));
  const staged = join(folder, 'rows.sqlite');
  try {
    const output = new DatabaseSync(staged);
    let rows = 0;
    try {
      output.exec('BEGIN; ' + schema);
      const insert = output.prepare(
        'INSERT INTO _development_cache VALUES (?, ?, ?, ?)'
      );
      const digest = createHash('sha256');
      let metadata = false;
      let complete = false;
      const input = await open(file, 'r');
      try {
        for await (const line of input.readLines()) {
          if (complete) throw new Error('Unexpected trailing data');
          const fields = JSON.parse(line);
          if (Array.isArray(fields)) {
            if (!eligible(fields))
              throw new Error('Not a historical documentation row');
            if (fields[0] === version) metadata = true;
            insert.run(...fields);
            digest.update(line + '\n');
            rows++;
          } else {
            if (
              fields.source !== source ||
              fields.rows !== rows ||
              fields.sha256 !== digest.digest('hex')
            )
              throw new Error('Wrong edition archive');
            complete = true;
          }
        }
      } finally {
        await input.close();
      }
      if (!metadata || !complete || rows < 2)
        throw new Error('Incomplete edition archive');
      output.exec('COMMIT');
    } finally {
      output.close();
    }
    linkSync(staged, db);
    return rows - 1;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

// Content computes version from the statements for the entire collection,
// after its hooks. Compare the website with the independent, cold pack.
export function versions(db: string) {
  const input = new DatabaseSync(db, { readOnly: true });
  try {
    input.exec('PRAGMA trusted_schema = OFF');
    const records = input
      .prepare(
        'SELECT id, version, structureVersion, ready FROM _content_info ORDER BY id'
      )
      .all()
      .filter(
        (row) =>
          typeof row.id === 'string' &&
          /^checksum_docs(?:_(?:de|es|fr|pt))?_\d+_\d+_x$/.test(row.id)
      );
    if (
      !records.length ||
      records.some(
        (row) => row.ready !== 1 || !row.version || !row.structureVersion
      )
    ) {
      throw new Error('Missing historical Content versions');
    }
    return createHash('sha256').update(JSON.stringify(records)).digest('hex');
  } finally {
    input.close();
  }
}

if (import.meta.main) {
  const db = 'apps/www/.data/content/contents.sqlite';
  const file = join(process.env.RUNNER_TEMP!, 'editions.jsonl');
  const source = process.env.EDITION_SOURCE;
  if (!source || !/^\d+-\d+-[a-f0-9]{40}$/.test(source))
    throw new Error('Unknown source run');
  const mode = process.argv[2];
  if (mode === 'versions') console.log(versions(db));
  else if (mode === 'save')
    console.log('Saved public edition rows', save(db, file, source));
  else if (mode === 'restore')
    console.log(
      'Restored public edition rows',
      await restore(db, file, source)
    );
  else throw new Error('Unknown action');
}
