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
import { versionSwitchLink } from '../../../packages/duxt/app/utils/version-paths';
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
  return { result, assembled, report: await linkReport(assembled, origin) };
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

it('takes the hash of a version switch for no fragment', async () => {
  const root = workspace();
  const lost = '/v1.x/target';
  const to = versionSwitchLink(lost, '/v1.x', '/', new Set(['/target']));
  // Not as the switch writes it: the checker does look at this page.
  const near = to.replace('=%2F', '=/');
  const { report } = await rendered(root, [
    page(lost, `<a href="${to}">Latest</a><a href="${near}">Near</a>`, 'a'),
    page('/', '<h1 id="heading">Start</h1>', 'b')
  ]);
  const finding = { route: lost, link: near, rule: 'missing-hash' };
  expect(check(root, report, []).failures).toContain(JSON.stringify(finding));
  expect(check(root, report, [finding]).failures).toEqual([]);
});

it('still fails on a version switch that leads to no page', async () => {
  const root = workspace();
  const to = versionSwitchLink(
    '/v1.x/a',
    '/v1.x',
    '/v2.x',
    new Set(['/v2.x/a'])
  );
  const { report } = await rendered(root, [
    page('/v1.x/a', `<a href="${to}">Next</a>`, 'a')
  ]);
  expect(check(root, report, []).failures[0]).toContain('(no-error-response)');
});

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
  const report = await linkReport(assembled, origin);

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

const notFound = 'Should not respond with status code 404 (Not Found).';
const noElement = (id: string) => `No element with id "${id}" found.`;
const noPage = (...links: string[]) =>
  links.map((link) => [link, 'no-error-response', notFound]);
const noId = (id: string, ...links: string[]) =>
  links.map((link) => [link, 'missing-hash', noElement(id)]);
/** Every spelling of a link into the site that leads nowhere. */
const spelledFindings = [
  ...noPage(
    '/missing-465',
    'https://docs.example/missing-465',
    '//docs.example/missing-465',
    // A path the site reads as the one above.
    'https://docs.example//missing-465',
    '//docs.example//missing-465',
    // Out of the folder no link is checked in.
    '/devtools/../missing-465',
    'https://docs.example/devtools/../missing-465',
    // A fragment the checker suggests another spelling for.
    '/missing-465#tel:x',
    '/missing-465#tel:ä',
    // A percent sign, escaped and as it stands.
    '/missing-465%25',
    '/missing-465%'
  ),
  ...noId(
    'bad',
    '/target#bad',
    'https://docs.example/target#bad',
    '//docs.example/target#bad',
    // The site under another spelling of its host.
    'https://docs.example:443/target#bad',
    '//docs.example:443/target#bad',
    'https://Docs.example/target#bad'
  ),
  ...noId('setup#bad', '/target#setup#bad'),
  // The same fragment, percent-encoded and as text.
  ...noId(
    'granularit%C3%A4',
    '/target#granularit%C3%A4',
    'https://docs.example/target#granularit%C3%A4',
    '../target#granularit%C3%A4',
    'https://docs.example/target#granularitä',
    '../target#granularitä'
  ),
  ...noId(
    '%C3%BCber#bad',
    '/target#%C3%BCber#bad',
    'https://docs.example/target#%C3%BCber#bad',
    '/target#über#bad',
    'https://docs.example/target#über#bad'
  )
].map(([link, rule, message]) => ({
  route: '/en/spelled',
  link: link!,
  rule: rule!,
  message: message!
}));
const spelled = [
  page(
    '/en/spelled',
    [
      ...spelledFindings.map(({ link }) => link),
      // Each of these leads somewhere, off the site, or where no link is
      // checked.
      '/target#granularit%C3%A4t',
      '../target#granularität',
      '/target#setup#actual',
      'https://docs.example/target#über',
      'https://docs.example/target#setup',
      'https://docs.example:443/target#setup',
      '//docs.example:443/target#setup',
      'https://Docs.example/target#setup',
      '//docs.example/target',
      'https://docs.example//target#setup',
      'https://elsewhere.example/missing-465',
      'https://elsewhere.example/target#bad',
      '/devtools/missing-465',
      'https://docs.example/devtools/missing-465',
      '/en/../devtools/missing-465'
    ]
      .map((href) => `<a href="${href}">Documentation</a>`)
      .join(''),
    'f'
  ),
  page(
    '/target',
    [
      '<h1 id="setup">Setup</h1>',
      '<h2 id="granularität">Granularität</h2>',
      '<h2 id="setup#actual">Actual</h2>',
      '<h2 id="über">Über</h2>'
    ].join(''),
    'd'
  ),
  page('/other', '<a href="/target">Target</a>', 'e')
];

it('fails on every spelling of a broken link into the site, on a rendered and on a reused page', async () => {
  const root = workspace();
  const first = await rendered(root, spelled);
  expect(first.assembled.checked.get('/en/spelled')!.reused).toBe(false);

  const cache = join(root, 'cache');
  stagePageCache(first.result, cache);
  const plan = planOf(spelled);
  const shards = join(root, 'next-shards');
  expect(
    renderWithCache(root, shards, plan, spelled, cache, ['/other']).reused
  ).toEqual(['/en/spelled', '/target']);
  const assembled = await assemble(
    root,
    join(root, 'next'),
    plan,
    shards,
    cache
  );
  expect(assembled.checked.get('/en/spelled')!.reused).toBe(true);

  const entries = spelledFindings.map(({ route, link, rule }) => ({
    route,
    link,
    rule
  }));
  const count = spelledFindings.length;
  for (const report of [first.report, await linkReport(assembled, origin)]) {
    const { failures } = check(root, report, []);
    expect(failures.slice(0, count).sort()).toEqual(
      spelledFindings
        .map(
          ({ route, link, rule, message }) =>
            `${route} links to ${link}: ${message} (${rule})`
        )
        .sort()
    );
    expect(failures[count]).toContain(
      `${count} broken internal links or fragments are not in`
    );
    // The baseline names a link as the page spells it.
    expect(failures.slice(count + 1).sort()).toEqual(
      entries.map((entry) => JSON.stringify(entry)).sort()
    );
    expect(check(root, report, entries).failures).toEqual([]);
  }
});

it('counts a finding only where the link leads into the site and the rule is one of the two', () => {
  const root = workspace();
  const reports = [
    ['https://elsewhere.example/gone', 'no-error-response'],
    ['//elsewhere.example/gone', 'no-error-response'],
    ['javascript:void(0)', 'no-javascript'],
    ['/gone', 'no-javascript'],
    ['/gone', 'no-error-response']
  ].map(([link, name]) => ({
    link,
    error: [{ name, scope: 'error', message: 'Broken.' }],
    warning: []
  }));
  expect(check(root, [{ route: '/page', reports }], []).failures).toEqual([
    '/page links to /gone: Broken. (no-error-response)',
    expect.stringContaining('1 broken internal link or fragment is not in'),
    JSON.stringify({ route: '/page', link: '/gone', rule: 'no-error-response' })
  ]);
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
