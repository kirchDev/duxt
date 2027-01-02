import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  contentCompatHash,
  writeContentBundle
} from '../../../packages/duxt/build/content/content-bundle.ts';
import { fitsImage } from '../scripts/ci-content-pack.ts';
import {
  parsedFixturePages,
  stageBuiltContent,
  stageContentPack
} from '../scripts/staged-content-pack.ts';

const compat = {
  checksumsStructure: {},
  databaseVersion: '1',
  tables: {},
  collectionMetaHash: 'tables',
  resolvedSourcesHash: 'these editions'
};
const fixtures = [
  'extensions',
  'wiki-unchanged',
  'wiki-renamed',
  'wikilinks'
] as const;
const keys = JSON.stringify({ pages: '1'.repeat(64) });
const commit = 'a'.repeat(40);
const manifest = {
  compat,
  usedComponents: ['Box'],
  provenance: { commit },
  checksums: {},
  redirects: {},
  media: {}
};
const read = (file: string) => readFileSync(file, 'utf8').trim();
let temp: string;
let site: string;
let early: string;
let original: string;
let active: string;
let parsed: string;
let built: string;
let changed: string;

beforeEach(async () => {
  vi.stubEnv('GITHUB_SHA', commit);
  temp = mkdtempSync(join(tmpdir(), 'duxt-early-'));
  site = join(temp, 'apps/www');
  mkdirSync(join(site, '.output'), { recursive: true });
  mkdirSync(join(site, 'fixtures/wiki-fixture'), { recursive: true });
  mkdirSync(join(temp, 'site'));
  writeFileSync(join(temp, 'site/www.json'), keys);
  for (const fixture of fixtures)
    writeFileSync(join(temp, `site/early-${fixture}.json`), keys);
  parsed = join(site, 'fixtures/wiki-fixture/parsed.log');
  original = join(temp, 'bundle');
  early = join(temp, 'prepared');
  active = join(temp, 'active');
  mkdirSync(active);
  writeFileSync(
    join(site, '.output/duxt-content-compat.json'),
    JSON.stringify({
      compatHash: contentCompatHash(compat),
      availableComponents: ['Box']
    })
  );
  built = (
    await writeContentBundle(
      { ...manifest, dumps: { wiki: 'built' } },
      original
    )
  ).bundleId;
  changed = (
    await writeContentBundle(
      { ...manifest, dumps: { wiki: 'changed' } },
      join(early, 'bundle')
    )
  ).bundleId;
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(temp, { recursive: true, force: true });
});

it('checks the actual component list and revision before publishing a prepared change', async () => {
  rmSync(original, { recursive: true });
  expect(fitsImage(site, temp, 'extensions')).toBe(true);
  vi.stubEnv('GITHUB_SHA', 'b'.repeat(40));
  expect(() => fitsImage(site, temp, 'extensions')).toThrow('provenance');
  vi.stubEnv('GITHUB_SHA', commit);
  await writeContentBundle(
    {
      ...manifest,
      usedComponents: ['Absent'],
      dumps: { wiki: 'other' }
    },
    join(early, 'bundle')
  );
  expect(() => fitsImage(site, temp, 'extensions')).toThrow(
    'unavailable MDC components: Absent'
  );
});

it.each(fixtures)(
  'requires the same parsed sources for %s even with compatible images',
  (name) => {
    if (name === 'wiki-unchanged')
      writeFileSync(join(early, 'bundle/current'), built);
    expect(fitsImage(site, temp, name)).toBe(true);
    const image = join(temp, 'site/www.json');
    writeFileSync(image, JSON.stringify({ pages: '2'.repeat(64) }));
    expect(fitsImage(site, temp, name)).toBe(false);
    for (const invalid of ['{}', '{"pages":""}', '{"pages":"malformed"}']) {
      writeFileSync(image, invalid);
      writeFileSync(join(temp, `site/early-${name}.json`), invalid);
      expect(fitsImage(site, temp, name)).toBe(false);
    }
  }
);

it('requires the original editions and the exact unchanged bundle', async () => {
  expect(fitsImage(site, temp, 'wiki-unchanged')).toBe(false);
  expect(fitsImage(site, temp, 'wiki-renamed')).toBe(true);
  await writeContentBundle(
    {
      ...manifest,
      compat: { ...compat, resolvedSourcesHash: 'another release' },
      dumps: { wiki: 'updated' }
    },
    original
  );
  expect(fitsImage(site, temp, 'wiki-renamed')).toBe(false);
  expect(() =>
    stageBuiltContent(site, active, {
      CI_PACK_BUNDLE: original,
      CI_PREPARED_PACK: early
    })
  ).toThrow('matching original bundle');
  writeFileSync(join(early, 'bundle/current'), '../invalid');
  expect(() => fitsImage(site, temp, 'extensions')).toThrow(
    'Invalid content bundle ID'
  );
});

it('moves the prepared pointer only after the built one and keeps the raw parse log', async () => {
  const env = {
    CI_PACK_BUNDLE: original,
    CI_PREPARED_PACK: early,
    DUXT_WIKI_TRACK_PARSE: '1',
    CI_CHECK_PART: 'renamed'
  };
  const log = join(site, 'fixtures/wiki-fixture/docs/renamed.md') + '\n';
  writeFileSync(join(early, 'parsed.log'), log);
  const first = stageBuiltContent(site, active, env);
  const next = stageContentPack(site, active, env);
  await next.packed;
  expect(existsSync(join(active, 'current'))).toBe(false);
  await first.publish();
  expect(read(join(active, 'current'))).toBe(built);
  await next.publish();
  expect(read(join(active, 'current'))).toBe(changed);
  expect(read(join(active, changed, 'dumps/wiki.txt'))).toBe('changed');
  expect(readFileSync(parsed, 'utf8')).toBe(log);
  expect(parsedFixturePages(parsed)).toEqual(['docs/renamed.md']);
});

it('uses the warm pointer without replacing the active immutable bundle', async () => {
  const env = {
    CI_PACK_BUNDLE: original,
    CI_PREPARED_PACK: early,
    DUXT_WIKI_TRACK_PARSE: '1',
    CI_CHECK_PART: 'unchanged'
  };
  rmSync(join(early, 'bundle', changed), { recursive: true });
  writeFileSync(join(early, 'bundle/current'), built);
  expect(fitsImage(site, temp, 'wiki-unchanged')).toBe(true);
  await stageBuiltContent(site, active, env).publish();
  await expect(stageContentPack(site, active, env).publish()).rejects.toThrow(
    'parsed.log'
  );
  expect(read(join(active, 'current'))).toBe(built);
  writeFileSync(join(early, 'parsed.log'), '');
  await stageContentPack(site, active, env).publish();
  expect(read(join(active, 'current'))).toBe(built);
  expect(read(join(active, built, 'dumps/wiki.txt'))).toBe('built');
  writeFileSync(join(early, 'bundle/current'), changed);
  await expect(stageContentPack(site, active, env).publish()).rejects.toThrow(
    'changed'
  );
  expect(read(join(active, 'current'))).toBe(built);
});
