import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Nuxt } from 'nuxt/schema';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { contentCacheFile } from '../../../packages/duxt/build/content/content-cache';
import { wwwPageInputs } from '../build/page-inputs';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-page-inputs-'));
  mkdirSync(dirname(contentCacheFile(root)), { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const DUMP = {
  docs: ['CREATE docs; -- structure', 'INSERT a released page;'],
  docs_main: ['CREATE docs_main; -- structure', 'INSERT a page of main;'],
  docs_de_main: ['CREATE docs_de_main; -- structure', 'INSERT eine Seite;']
};

/** The inputs of two pages of `main`, the first with this heading and text. */
function inputs(heading: string, text: string) {
  const db = new DatabaseSync(contentCacheFile(root));
  db.exec(`DROP TABLE IF EXISTS _development_cache;
    CREATE TABLE _development_cache (id TEXT PRIMARY KEY, value TEXT, checksum TEXT)`);
  const insert = db.prepare('INSERT INTO _development_cache VALUES (?, ?, ?)');
  const page = (name: string, heading: string, text: string) => {
    const id = `docs_main/${name}.md`;
    const value = [
      ['h2', { id: 'first' }, heading],
      ['p', {}, text]
    ];
    const body = { type: 'minimark', value };
    const content = { id, path: `/main/${name}`, body, rawbody: text };
    insert.run(id, JSON.stringify(content), 'x');
  };
  page('guide', heading, text);
  page('start', 'Start', 'Another page.');
  db.close();
  const nuxt = { options: { rootDir: root, runtimeConfig: {} } };
  return wwwPageInputs(nuxt as unknown as Nuxt, { dump: DUMP });
}

it('opts the website into grouping translations on a fresh build', () => {
  expect(inputs('First', 'Text.').groupTranslations).toBe(true);
});

it('leaves the rows of `main` to its pages and all others to every page', () => {
  expect(inputs('First', 'Text.').dump).toEqual({
    docs: DUMP.docs,
    docs_main: ['CREATE docs_main; -- structure'],
    docs_de_main: ['CREATE docs_de_main; -- structure']
  });
});

it('renders one page again for its text, and every page for a heading', () => {
  const before = inputs('First', 'Text.');
  const text = inputs('First', 'Another text.');
  const heading = inputs('Second', 'Text.');

  expect(text.content).toEqual(before.content);
  expect(heading.content).not.toEqual(before.content);
  for (const { byPath } of [text, heading]) {
    expect(byPath.get('/main/guide')).not.toEqual(
      before.byPath.get('/main/guide')
    );
    expect(byPath.get('/main/start')).toEqual(before.byPath.get('/main/start'));
  }
});
