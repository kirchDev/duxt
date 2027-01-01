import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  parsedFiles,
  parsedFixturePages,
  parsedLocalFiles,
  stageChangedContent
} from '../scripts/staged-content-pack.ts';

// It would fetch the history of this checkout.
vi.mock('../scripts/full-history.ts', () => ({ ensureFullHistory() {} }));

let root: string;
let site: string;
let bundles: string;
let page: string;
const read = (...path: string[]) => readFileSync(join(...path), 'utf8');

/** Packs one page, and takes long enough for a change to come too early. */
const packer = `
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const directory = process.argv[process.argv.indexOf('--publish') + 1];
appendFileSync('packs.log', process.pid + '\\n');
// Ends on its own, should a test fail to stop it.
if (process.env.PACK === 'hang') setTimeout(() => {}, 30_000);
else {
  await new Promise((resolve) => setTimeout(resolve, 200));
  const text = readFileSync('page.md', 'utf8').trim();
  if (text === process.env.PACK) {
    console.error('cannot pack ' + text);
    process.exit(1);
  }
  mkdirSync(directory + '/id-' + text, { recursive: true });
  writeFileSync(directory + '/id-' + text + '/page', text);
  writeFileSync(directory + '/current', 'id-' + text + '\\n');
}
`;
/** What `Build (pack)` hands over, for a site with these editions. */
function ciBundle(compatHash = 'these editions') {
  const given = join(root, 'given');
  mkdirSync(join(given, 'id-ci'), { recursive: true });
  writeFileSync(
    join(given, 'id-ci/bundle.json'),
    JSON.stringify({ compatHash })
  );
  writeFileSync(join(given, 'id-ci/page'), 'from ci');
  writeFileSync(join(given, 'current'), 'id-ci\n');
  return given;
}
const packs = () =>
  existsSync(join(site, 'packs.log'))
    ? read(site, 'packs.log').trim().split('\n').map(Number)
    : [];
const stageChange = (env: Record<string, string> = {}) =>
  stageChangedContent(
    site,
    bundles,
    () => writeFileSync(page, 'changed'),
    { ...process.env, ...env },
    20_000
  );

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-staged-pack-'));
  site = join(root, 'apps/www');
  bundles = join(root, 'bundles');
  page = join(site, 'page.md');
  const bin = join(root, 'packages/duxt/bin');
  for (const directory of [join(site, '.output'), bundles, bin])
    mkdirSync(directory, { recursive: true });
  writeFileSync(
    join(site, '.output/duxt-content-compat.json'),
    JSON.stringify({ compatHash: 'these editions' })
  );
  writeFileSync(join(bin, 'duxt.mjs'), packer);
  writeFileSync(page, 'built');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it('packs the built content, then the changed one, before either is published', async () => {
  const staged = stageChange();
  try {
    await vi.waitFor(() => expect(packs()).toHaveLength(2), 10_000);
    expect(readdirSync(bundles)).not.toContain('current');
    await staged.publishBuilt();
    expect(read(bundles, 'current')).toBe('id-built\n');
    expect(read(bundles, 'id-built/page')).toBe('built');
    await staged.publishChanged();
    expect(read(bundles, 'current')).toBe('id-changed\n');
    expect(read(bundles, 'id-changed/page')).toBe('changed');
  } finally {
    await staged.stop();
  }
});

it('takes the bundle CI made of the built content, and packs the change at once', async () => {
  const given = ciBundle();
  const staged = stageChange({ CI_PACK_BUNDLE: given });
  try {
    await staged.publishBuilt();
    expect(read(bundles, 'current')).toBe('id-ci\n');
    expect(read(bundles, 'id-ci/page')).toBe('from ci');
    await staged.publishChanged();
    expect(read(bundles, 'current')).toBe('id-changed\n');
    expect(packs()).toHaveLength(1);
    // Another check of the same job may start from it too.
    expect(read(given, 'id-ci/page')).toBe('from ci');
  } finally {
    await staged.stop();
  }
});

it('packs the built content here when a release came out between the builds', async () => {
  const staged = stageChange({ CI_PACK_BUNDLE: ciBundle('one more') });
  try {
    await staged.publishBuilt();
    expect(read(bundles, 'current')).toBe('id-built\n');
    await staged.publishChanged();
    expect(read(bundles, 'current')).toBe('id-changed\n');
  } finally {
    await staged.stop();
  }
});

it('reports a pack that failed, and changes nothing after it', async () => {
  const staged = stageChange({ PACK: 'built' });
  try {
    await expect(staged.publishBuilt()).rejects.toThrow('cannot pack built');
    await expect(staged.publishChanged()).rejects.toThrow('cannot pack built');
    expect(read(page)).toBe('built');
  } finally {
    await staged.stop();
  }
});

it('reports a failed pack of the change, but not for the built content', async () => {
  const staged = stageChange({ PACK: 'changed' });
  try {
    await staged.publishBuilt();
    await expect(staged.publishChanged()).rejects.toThrow(
      'cannot pack changed'
    );
    expect(read(bundles, 'current')).toBe('id-built\n');
  } finally {
    await staged.stop();
  }
});

it.each([
  ['built', false],
  ['changed', true]
])('ends the pack of the %s content with the check', async (_, fromCi) => {
  const staged = stageChange({
    PACK: 'hang',
    ...(fromCi && { CI_PACK_BUNDLE: ciBundle() })
  });
  let stopped = 0;
  try {
    await vi.waitFor(() => expect(packs()).toHaveLength(1), 10_000);
  } finally {
    stopped = performance.now();
    await staged.stop();
  }
  // And not with the timeout of the pack.
  expect(performance.now() - stopped).toBeLessThan(10_000);
  // Signal 0 only asks whether the process is there.
  expect(() => process.kill(packs()[0]!, 0)).toThrow('ESRCH');
  expect(packs()).toHaveLength(1);
});

it('tells the pages of the fixture, of this repository and of a download apart', () => {
  const log = join(site, 'fixtures/wiki-fixture/parsed.log');
  mkdirSync(dirname(log), { recursive: true });
  const files = [
    join(dirname(log), 'docs/renamed.md'),
    join(root, 'docs/index.md'),
    join(site, '.data/content/a-branch/docs/index.md')
  ];
  writeFileSync(log, files.map((file) => `${file}\n`).join(''));
  expect(parsedFiles(log)).toHaveLength(3);
  expect(parsedLocalFiles(log)).toEqual([
    'docs/renamed.md',
    '../../../../docs/index.md'
  ]);
  expect(parsedFixturePages(log)).toEqual(['docs/renamed.md']);
});
