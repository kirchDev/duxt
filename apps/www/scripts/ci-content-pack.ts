import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertContentCompatibility,
  contentCompatHash
} from '../../../packages/duxt/build/content/content-bundle.ts';
import {
  contentFixture,
  type ContentFixture
} from './content-pack-fixtures.ts';
import { startContentPack } from './staged-content-pack.ts';

const current = (dir: string) => {
  const id = readFileSync(join(dir, 'current'), 'utf8').trim();
  if (!/^[a-f0-9]{64}$/.test(id)) throw new Error('Invalid content bundle ID.');
  return id;
};

const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'));

/** Run the same warm command as the check, before the site has finished.
 * Only the compatibility assertion needs the image. */
async function prepare(site: string, temp: string, name: ContentFixture) {
  const edits = contentFixture(site, name);
  const ready = join(temp, 'prepared');
  const pending = join(ready, 'bundle');
  const unchanged = name === 'wiki-unchanged';
  const parsed = join(site, 'fixtures/wiki-fixture/parsed.log');
  const track = name.startsWith('wiki');
  mkdirSync(pending, { recursive: true });
  const target = unchanged ? join(temp, 'bundle') : pending;
  try {
    if (unchanged) current(target);
    edits.change();
    if (track) writeFileSync(parsed, '');
    await startContentPack(
      site,
      target,
      { ...process.env, ...(track && { DUXT_WIKI_TRACK_PARSE: '1' }) },
      name === 'infobox' ? 600_000 : 300_000,
      null
    ).result;
    console.log(`Prepared ${name} bundle ${current(target)}.`);
    if (unchanged)
      copyFileSync(join(target, 'current'), join(pending, 'current'));
    if (track) copyFileSync(parsed, join(ready, 'parsed.log'));
  } finally {
    edits.restore();
    if (track) rmSync(parsed, { force: true });
  }
}

/** A moving release or a changed original means the old, local pack path
 * must run, including the unchanged wiki check's second attempt. */
export function fitsImage(site: string, temp: string, name: ContentFixture) {
  const early = join(temp, 'prepared/bundle');
  const original = join(temp, 'bundle');
  const id = current(early);
  if (name === 'wikilinks') {
    // The report itself always runs on the builder's rows and build notes.
    // Only reuse a warm parse with the same input IDs and checksums.
    const { pages } = json(join(temp, 'site/www.json'));
    if (
      !/^[a-f0-9]{64}$/.test(pages) ||
      pages !== json(join(temp, 'site/early-wikilinks.json')).pages
    )
      return false;
  }
  const siteCompat = json(join(site, '.output/duxt-content-compat.json'));
  let folder = early;
  if (name !== 'extensions') {
    const built = current(original);
    const base = json(join(original, built, 'bundle.json'));
    if (base.compatHash !== siteCompat.compatHash) return false;
    if (name === 'wiki-unchanged') {
      if (id !== built) return false;
      folder = original;
    }
  }
  const pack = json(join(folder, id, 'bundle.json'));
  if (
    pack.provenance.commit !== process.env.GITHUB_SHA ||
    pack.compatHash !== contentCompatHash(pack.compat)
  )
    throw new Error('The prepared content does not match its provenance.');
  if (pack.compatHash !== siteCompat.compatHash) return false;
  assertContentCompatibility(pack.compat, pack.usedComponents, siteCompat);
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const site = fileURLToPath(new URL('..', import.meta.url));
  const temp = process.env.RUNNER_TEMP!;
  const [command, name] = process.argv.slice(2);
  if (
    name !== 'extensions' &&
    name !== 'infobox' &&
    name !== 'wikilinks' &&
    name !== 'wiki-unchanged' &&
    name !== 'wiki-renamed'
  )
    throw new Error(`Unknown content fixture: ${name}`);
  if (command === 'prepare') await prepare(site, temp, name);
  else if (command === 'check') {
    if (fitsImage(site, temp, name)) {
      console.error(`Using the prepared ${name} pack.`);
      console.log(`CI_PREPARED_PACK=${join(temp, 'prepared')}`);
    } else
      console.error('Content has moved. Packing again with the built image.');
  } else throw new Error(`Unknown content pack command: ${command}`);
}
