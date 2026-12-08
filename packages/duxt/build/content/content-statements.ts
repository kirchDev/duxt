/**
 * The longest SQL statement Cloudflare D1 runs, in bytes. Content's importer
 * logs a longer one as failed and carries on, so the page is simply missing.
 */
export const MAX_STATEMENT_BYTES = 100_000;

/** How much of one value a follow-up statement carries, as in Content itself. */
const CHUNK_BYTES = 70_000;

const bytes = (text: string) => Buffer.byteLength(text);
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;

/** The values of one `INSERT`, as Content writes them: literals or bare words. */
function splitValues(list: string): string[] {
  const values: string[] = [];
  const value = /('[^']*(?:''[^']*)*'|[^',]+)(?:, |$)/y;
  while (value.lastIndex < list.length) {
    const match = value.exec(list);
    if (!match) throw new Error('duxt: unreadable Content INSERT.');
    values.push(match[1]!);
  }
  return values;
}

/** Column names in table order, read off the collection's `CREATE TABLE`. */
function tableColumns(dump: string[], table: string): string[] {
  const prefix = `CREATE TABLE IF NOT EXISTS ${table} (`;
  const row = dump.find((statement) => statement.startsWith(prefix));
  // Every column but the leading `id` is quoted, and starts its definition.
  return row
    ? [
        'id',
        ...[...row.matchAll(/, "([A-Za-z_][\w]*)" [A-Z]/g)].map(
          (match) => match[1]!
        )
      ]
    : [];
}

/** Pieces of `value`, none longer than `size` bytes once its quotes are doubled
 * and none ending inside a character. */
function chunks(value: string, size: number): string[] {
  const result: string[] = [];
  let piece: string[] = [];
  let length = 0;
  for (const character of value) {
    const cost = character === "'" ? 2 : bytes(character);
    if (length + cost > size) {
      result.push(piece.join(''));
      piece = [];
      length = 0;
    }
    piece.push(character);
    length += cost;
  }
  result.push(piece.join(''));
  return result;
}

/**
 * One oversized `INSERT` as a shorter one and the `UPDATE`s that append the
 * rest.
 *
 * Content already does this, but only to a page's LONGEST value: a page whose
 * body and Markdown are both long keeps an `INSERT` over the limit. The
 * follow-ups have Content's own form — each names the hash the one before left
 * and only the last sets the hash the next statement expects — so an import cut
 * off half way leaves a hash no dump lists, and the next one starts the row
 * over.
 */
function splitInsert(row: string, dump: string[]): string[] {
  const match = /^INSERT INTO (\S+) VALUES \(([\s\S]*)\); -- (\S+)$/.exec(row);
  if (!match) return [row];
  const [, table, list, tag] = match as unknown as string[];
  const values = splitValues(list!);
  const columns = tableColumns(dump, table!);
  if (columns.length !== values.length)
    throw new Error(`duxt: the columns of ${table} do not match its rows.`);

  const id = values[0]!;
  const finalHash = values.at(-1)!;
  const insert = () => `INSERT INTO ${table} VALUES (${values.join(', ')});`;
  const appended: { column: string; text: string }[] = [];
  // Longest first, until the rest fits. Never the id or the hash.
  const candidates = values
    .map((value, index) => ({ index, size: bytes(value) }))
    .slice(1, -1)
    .filter(({ index }) => values[index]!.startsWith("'"))
    .toSorted((left, right) => right.size - left.size);
  // What Content cut already continues in its own statements, which append to
  // the end of the value: the rest of it has to be in place before they run,
  // and it is, because these statements come first.
  for (const { index } of candidates) {
    // The hash grows by the offset it carries until the last append.
    if (bytes(insert()) + 32 < MAX_STATEMENT_BYTES) break;
    const value = values[index]!.slice(1, -1).replaceAll("''", "'");
    values[index] = "''";
    for (const text of chunks(value, CHUNK_BYTES))
      appended.push({ column: columns[index]!, text });
  }
  if (!appended.length) return [row];

  const hash = (step: number) =>
    step === appended.length ? finalHash : `'${tag}-${step + 1}'`;
  values[values.length - 1] = hash(0);
  return [
    `${insert()} -- ${tag}`,
    ...appended.map(
      ({ column, text }, step) =>
        `UPDATE ${table} SET ${column} = CONCAT(${column}, ${literal(text)}), "__hash__" = ${hash(step + 1)} WHERE id = ${id} AND "__hash__" = ${hash(step)}; -- ${tag}`
    )
  ];
}

/** What Content's templates read its dumps and checksums from. */
export interface ContentManifest {
  checksum: Record<string, string>;
  dump: Record<string, string[]>;
}

const tooLong = (row: string) =>
  bytes(row.slice(0, row.lastIndexOf(' -- '))) >= MAX_STATEMENT_BYTES;

/**
 * Splits every statement D1 would refuse, in place, and returns the
 * collections it changed.
 *
 * THE CHECKSUM CHANGES WITH THEM. A database that imported the old statements
 * lacks the page and still counts as complete under the old checksum, so it
 * would never import the collection again. Under a new one it does, and
 * Content then adds only the rows that are missing.
 */
export function splitLongStatements(manifest: ContentManifest): string[] {
  const changed: string[] = [];
  for (const [collection, dump] of Object.entries(manifest.dump)) {
    if (!dump.some(tooLong)) continue;
    const before = manifest.checksum[collection]!;
    const after = `${before}-split`;
    manifest.dump[collection] = dump.flatMap((row) => {
      if (row.endsWith(' -- meta'))
        return [row.replace(`'${before}'`, `'${after}'`)];
      return tooLong(row) ? splitInsert(row, dump) : [row];
    });
    manifest.checksum[collection] = after;
    changed.push(collection);
  }
  return changed;
}
