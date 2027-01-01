import assert from 'node:assert/strict';
import {
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startBuiltServer } from './built-server.ts';
import {
  parsedFiles,
  parsedLocalFiles,
  stageBuiltContent,
  startContentPack
} from './staged-content-pack.ts';
import { assertWikiFixture } from './wiki-assertions.ts';

// Each part packs once, and CI gives each a runner. Without one both run here.
const part = process.env.CI_CHECK_PART;
assert.ok(
  !part || part === 'unchanged' || part === 'renamed',
  `unknown wiki check part: ${part}`
);
const site = fileURLToPath(new URL('..', import.meta.url));
const fixture = join(site, 'fixtures/wiki-fixture');
const original = join(fixture, 'docs/target.md');
const renamed = join(fixture, 'docs/renamed.md');
const source = readFileSync(original, 'utf8');
const parsed = join(fixture, 'parsed.log');
const bundles = mkdtempSync(join(tmpdir(), 'duxt-wiki-bundles-'));
const origin = 'http://127.0.0.1:3127';
const server = startBuiltServer({
  port: 3127,
  origin,
  env: {
    NUXT_SITE_URL: origin,
    NUXT_PUBLIC_I18N_BASE_URL: origin,
    DUXT_CONTENT_BUNDLE_DIR: bundles,
    NUXT_DUXT_CONTENT_BUNDLES_POLL_SECONDS: '1',
    NUXT_DUXT_CONTENT_BUNDLES_STATUS_ROUTE: 'true'
  }
});
const packEnv = { ...process.env, DUXT_WIKI_TRACK_PARSE: '1' };
const pack = async () => {
  writeFileSync(parsed, '');
  await startContentPack(site, bundles, packEnv).result;
};
const current = () => readFileSync(join(bundles, 'current'), 'utf8').trim();
const activated = async () => {
  const expected = current();
  const deadline = Date.now() + 60_000;
  let status: {
    active?: { id: string };
    lastRejection?: { id: string; reason: string };
  } = {};
  while (Date.now() < deadline) {
    const response = await fetch(`${origin}/__duxt/content-bundle`, {
      signal: AbortSignal.timeout(10_000)
    });
    assert.equal(response.status, 200, await response.clone().text());
    status = (await response.json()) as typeof status;
    if (status.active?.id === expected) return;
    if (status.lastRejection?.id === expected)
      assert.fail(`Bundle rejected: ${status.lastRejection.reason}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(`Bundle was not activated: ${JSON.stringify(status)}`);
};

try {
  await server.ready();
  const initial = await assertWikiFixture(origin);
  await stageBuiltContent(site, bundles, packEnv).publish();
  await activated();
  if (part !== 'renamed') {
    let unchanged = current();
    await pack();
    if (current() !== unchanged) {
      // A branch may have moved on after CI made the bundle.
      console.log(
        `The bundle no longer has the content packed here. Parsed: ${parsedFiles(parsed).join(', ') || 'nothing'}`
      );
      unchanged = current();
      await pack();
    }
    assert.deepEqual(
      parsedFiles(parsed),
      [],
      'an unchanged pack parses no files'
    );
    assert.equal(
      current(),
      unchanged,
      'the warm pack publishes identical data'
    );
    await activated();
    assert.deepEqual(await assertWikiFixture(origin), initial);
  }
  if (part !== 'unchanged') {
    renameSync(original, renamed);
    // A body no earlier run wrote. Content keeps a parse-cache row for every file
    // it ever parsed, and a row for this path from a previous run — on a machine
    // or a CI cache that kept `.data` — would let the pack skip the parse this
    // check exists to observe.
    writeFileSync(
      renamed,
      source.replace('title: Élite_%', 'title: Renamed') +
        `\n<!-- check-wiki run ${process.pid}-${Date.now()} -->\n`
    );
    await pack();
    assert.deepEqual(
      parsedLocalFiles(parsed),
      ['docs/renamed.md'],
      'neither an unchanged page nor one that links to the renamed one is parsed again'
    );
    await activated();
    const deadline = Date.now() + 20_000;
    while (true) {
      try {
        await assertWikiFixture(origin, true);
        break;
      } catch (error) {
        if (Date.now() > deadline) throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  // A bundle computes its redirects without a prerender, so it names the
  // paths prerender-only handlers wrote in this build as edition redirects;
  // the files keep their URLs once it is active (#203, round 9).
  for (const [path, body] of [
    ['/hooked', 'edition-fixture-hooked'],
    ['/crawled', 'edition-fixture-crawled'],
    ['/scheduled', 'edition-fixture-scheduled'],
    // The static server answers a written file at both spellings, so the
    // bundle may take neither (round 10).
    ['/slash/', 'edition-fixture-slash'],
    ['/slash', 'edition-fixture-slash']
  ] as const) {
    const response = await fetch(`${origin}${path}`, { redirect: 'manual' });
    assert.equal(
      response.status,
      200,
      `${path} keeps its prerendered file with a bundle active`
    );
    const text = (await response.text()).trim();
    assert.ok(
      text === body || text.includes(`>${body}<`),
      `${path} answers ${body}, not: ${text.slice(0, 120)}`
    );
  }
  console.log(
    `Wiki check passed (${part ?? 'unchanged and renamed'}) — real rows, batched title/alias/path/incoming queries, warm cache and renamed target through bundles without reparsing its linker.`
  );
} catch (error) {
  if (server.stderr().trim()) console.error(server.stderr());
  throw error;
} finally {
  rmSync(renamed, { force: true });
  writeFileSync(original, source);
  rmSync(parsed, { force: true });
  await server.stop();
  rmSync(bundles, { recursive: true, force: true });
}
