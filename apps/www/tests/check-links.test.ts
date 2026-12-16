import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { stagePageCache } from '../../../packages/duxt/build/prerender/page-cache';
import {
  assemble,
  linkReport,
  planOf,
  renderEverything,
  renderWithCache,
  type SitePage
} from '../../../packages/duxt/tests/fixtures/split-assembly';
import { checkLinks } from '../scripts/check-links';

const origin = 'https://docs.example';
const roots: string[] = [];
afterEach(() =>
  roots
    .splice(0)
    .forEach((root) => rmSync(root, { recursive: true, force: true }))
);

function workspace() {
  const root = mkdtempSync(join(tmpdir(), 'duxt-check-links-'));
  roots.push(root);
  return root;
}

function check(
  root: string,
  report: unknown,
  baseline: object[],
  withholdReused?: string
) {
  writeFileSync(join(root, 'report.json'), JSON.stringify(report));
  writeFileSync(
    join(root, 'baseline.jsonl'),
    baseline.map((line) => `${JSON.stringify(line)}\n`).join('')
  );
  return checkLinks({
    report: join(root, 'report.json'),
    baseline: join(root, 'baseline.jsonl'),
    origin,
    withholdReused
  });
}

const page = (path: string, html: string, input: string): SitePage => ({
  path,
  html: `<html>${html}</html>`,
  group: 'en',
  input: input.repeat(64)
});

const site = [
  page(
    '/source',
    '<a href="/missing">Missing</a><a href="/target#nowhere">Nowhere</a><a href="/target#heading">Heading</a>',
    'c'
  ),
  page('/target', '<h1 id="heading">Target</h1>', 'd'),
  page('/other', '<a href="/source">Source</a>', 'e')
];
const brokenLink = {
  route: '/source',
  link: '/missing',
  rule: 'no-error-response'
};
const brokenFragment = {
  route: '/source',
  link: '/target#nowhere',
  rule: 'missing-hash'
};

/** The report of a build that rendered every page of `pages`. */
async function rendered(root: string, pages: SitePage[]) {
  const plan = planOf(pages);
  const shards = join(root, 'shards');
  renderEverything(shards, plan, pages);
  const result = join(root, 'result');
  const assembled = await assemble(root, result, plan, shards);
  return { result, report: linkReport(assembled, origin) };
}

it('passes the findings the baseline records and names the lines nothing matches', async () => {
  const root = workspace();
  const { report } = await rendered(root, site);
  const fixed = { route: '/other', link: '/gone', rule: 'no-error-response' };
  const result = check(root, report, [brokenLink, brokenFragment, fixed]);
  expect(result.failures).toEqual([]);
  expect(result.summary).toContain('2 broken internal links and fragments');
  expect(result.summary).toContain(JSON.stringify(fixed));
  expect(check(root, report, [brokenLink, brokenFragment]).summary).not.toMatch(
    /no longer match/
  );
});

it.each([
  [
    'link',
    brokenFragment,
    brokenLink,
    '/source links to /missing: Should not respond with status code 404 (Not Found). (no-error-response)'
  ],
  [
    'fragment',
    brokenLink,
    brokenFragment,
    '/source links to /target#nowhere: No element with id "nowhere" found. (missing-hash)'
  ]
])(
  'fails on a broken %s the baseline does not record',
  async (_kind, known, fresh, message) => {
    const root = workspace();
    const { report } = await rendered(root, site);
    expect(check(root, report, [known]).failures).toEqual([
      message,
      expect.stringContaining(
        '1 broken internal link or fragment is not in apps/www/link-baseline.jsonl.'
      ),
      JSON.stringify(fresh)
    ]);
  }
);

it('fails on a broken link and a broken fragment of a page the build reused', async () => {
  const root = workspace();
  // The generation a later build reuses passed with both findings recorded.
  const first = await rendered(root, site);
  expect(
    check(root, first.report, [brokenLink, brokenFragment]).failures
  ).toEqual([]);
  const cache = join(root, 'cache');
  stagePageCache(first.result, cache);

  const plan = planOf(site);
  const shards = join(root, 'next-shards');
  expect(
    renderWithCache(root, shards, plan, site, cache, ['/other']).reused
  ).toEqual(['/source', '/target']);
  const assembled = await assemble(
    root,
    join(root, 'next'),
    plan,
    shards,
    cache
  );
  // Not rendered and not parsed: the links are the ones stored for the page.
  expect(assembled.checked.get('/source')!.reused).toBe(true);
  const report = linkReport(assembled, origin);

  expect(check(root, report, [brokenLink, brokenFragment]).failures).toEqual(
    []
  );
  expect(check(root, report, [brokenFragment]).failures).toEqual([
    expect.stringContaining('/source links to /missing:'),
    expect.stringContaining('1 broken internal link or fragment is not in'),
    JSON.stringify(brokenLink)
  ]);
  expect(check(root, report, [brokenLink]).failures).toEqual([
    expect.stringContaining('/source links to /target#nowhere:'),
    expect.stringContaining('1 broken internal link or fragment is not in'),
    JSON.stringify(brokenFragment)
  ]);
  expect(check(root, report, []).failures).toHaveLength(5);

  // The control a measurement build runs: it has to fail on what it withholds.
  const control = check(root, report, [brokenLink, brokenFragment], shards);
  expect(control.failures).toEqual([]);
  expect(control.summary).toContain('/source links to /missing:');
  expect(control.summary).toContain('/source links to /target#nowhere:');
  expect(check(root, report, [brokenLink], shards).failures).toEqual([
    expect.stringContaining('Link check control: withholding')
  ]);
  // A build that reused nothing has nothing to withhold.
  expect(
    check(
      root,
      first.report,
      [brokenLink, brokenFragment],
      join(root, 'shards')
    ).summary
  ).toContain('nothing to withhold');
});

it('counts only broken links and fragments of the site itself', () => {
  const root = workspace();
  const reports = [
    ['https://elsewhere.example/gone', 'no-error-response'],
    ['javascript:void(0)', 'no-javascript'],
    ['https://docs.example/gone', 'no-error-response'],
    ['//docs.example/away', 'no-error-response'],
    ['relative/gone', 'no-error-response']
  ].map(([link, name]) => ({
    link,
    error: [{ name, scope: 'error', message: 'Broken.' }],
    warning: []
  }));
  expect(
    check(root, [{ route: '/page', reports }], []).failures.slice(-3)
  ).toEqual(
    ['https://docs.example/gone', '//docs.example/away', 'relative/gone']
      .sort()
      .map((link) =>
        JSON.stringify({ route: '/page', link, rule: 'no-error-response' })
      )
  );
});

it('fails without a report it can read and on a baseline line that is no finding', () => {
  const root = workspace();
  mkdirSync(join(root, 'empty'));
  writeFileSync(join(root, 'baseline.jsonl'), '');
  expect(
    checkLinks({
      report: join(root, 'empty', 'link-checker-report.json'),
      baseline: join(root, 'baseline.jsonl'),
      origin
    }).failures
  ).toEqual([expect.stringMatching(/^No link report to check at .*ENOENT/)]);
  expect(check(root, { routes: [] }, []).failures).toEqual([
    'The link report is not a list of page reports.'
  ]);

  writeFileSync(join(root, 'report.json'), '[]');
  writeFileSync(
    join(root, 'baseline.jsonl'),
    `${JSON.stringify(brokenLink)}\n{"route":"/source"}\n`
  );
  expect(
    checkLinks({
      report: join(root, 'report.json'),
      baseline: join(root, 'baseline.jsonl'),
      origin
    }).failures
  ).toEqual([
    'Line 2 of the link baseline is not a finding: {"route":"/source"}'
  ]);
});
