import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { parse } from 'yaml';

/**
 * bumpthis puts a squash message's notes block only on the components the commit
 * touches, so a companion layer gets its link to the upgrade guide from a change
 * file (docs/11.contributing/1.releases.md).
 */
interface Release {
  /** Each upgrade guide's Markdown by its version. */
  guides: Record<string, string>;
  /** Each change file's text by its path. */
  changes: Record<string, string>;
  /** Each bumpthis component's current version. */
  versions: Record<string, string>;
  /** Whether this is a pull request into `main`. */
  intoMain: boolean;
}

const GUIDES =
  'https://github.com/kirchDev/duxt/blob/main/skills/upgrade-duxt/upgrades/';

const isNewer = (version: string, than: string) =>
  version.localeCompare(than, 'en', { numeric: true }) > 0;

/** Every row of a guide's package table: its two cells that matter here. */
function packageRows(markdown: string) {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((line) =>
    /^\| *Published package\b/.test(line)
  );
  const table = start < 0 ? [] : lines.slice(start);
  const end = table.findIndex((line) => !line.startsWith('|'));
  const [header, , ...rows] = table
    .slice(0, end < 0 ? undefined : end)
    .map((line) =>
      line
        .split(/(?<!\\)\|/)
        .slice(1, -1)
        .map((cell) => cell.trim())
    );
  const names = header?.indexOf('Published package') ?? -1;
  const instructions = header?.indexOf('Upgrade instructions') ?? -1;
  if (names < 0 || instructions < 0) return [];
  return rows.map((row) => ({
    names: row[names] ?? '',
    instructions: row[instructions] ?? ''
  }));
}

/** `@kirchdev/duxt-wiki`, plain or as a link, is the component `duxt-wiki`. */
const componentOf = (name: string) =>
  name
    .replace(/^\[(.+)\]\(\S+\)$/, '$1')
    .match(/^@kirchdev\/([a-z][a-z-]*)$/)?.[1];

/** The components a change file names, and the guide versions it links. */
function readChange(text: string) {
  const [, header = '', note = ''] =
    text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/) ?? [];
  return {
    components: Object.keys((parse(header) as object | null) ?? {}),
    guides: note
      .split(GUIDES)
      .slice(1)
      .map((rest) => rest.match(/^(.+?)\.md\b/)?.[1] ?? '')
  };
}

function noteProblems(release: Release): string[] {
  const { guides, changes, versions, intoMain } = release;
  const problems: string[] = [];
  /** Per guide, whether each component's row asks for more than a bump. */
  const needsAction: Record<string, Record<string, boolean>> = {};
  for (const [version, markdown] of Object.entries(guides)) {
    const rows = (needsAction[version] = {} as Record<string, boolean>);
    const table = packageRows(markdown);
    if (!table.length)
      problems.push(`${version}.md: it has no readable package table`);
    for (const { names, instructions } of table)
      for (const name of names.split(',').map((name) => name.trim())) {
        const component = componentOf(name);
        if (component && component in versions)
          rows[component] = !instructions.startsWith('Bump only');
        else
          problems.push(
            `${version}.md: "${name}" is no package of a component in bumpthis.toml`
          );
      }
  }

  const linked = new Set<string>();
  for (const [path, text] of Object.entries(changes)) {
    const change = readChange(text);
    for (const version of change.guides) {
      const rows = needsAction[version];
      if (!rows)
        problems.push(`${path}: the linked guide ${version}.md is missing`);
      else
        for (const component of change.components) {
          linked.add(`${component} ${version}`);
          if (!rows[component])
            problems.push(
              `${path}: ${component} ${component in rows ? 'is bump-only' : 'has no row'} in ${version}.md, so its notes get no link`
            );
        }
    }
  }

  for (const [version, rows] of Object.entries(needsAction))
    for (const [component, action] of Object.entries(rows))
      if (
        intoMain &&
        action &&
        component !== 'duxt' &&
        isNewer(version, versions[component]!) &&
        !linked.has(`${component} ${version}`)
      )
        problems.push(
          `${component}: no change file links ${GUIDES}${version}.md`
        );
  return problems;
}

const guide = (...rows: [names: string, instructions: string][]) =>
  [
    '# duxt family 0.30.0',
    '',
    '| Published package | Previous release | Upgrade instructions |',
    '| --- | --- | --- |',
    ...rows.map(([names, text]) => `| ${names} | 0.29.0 | ${text} |`),
    '',
    '## Rebuild'
  ].join('\n');

const versions = {
  duxt: '0.29.0',
  'duxt-meilisearch': '0.29.0',
  'duxt-typesense': '0.29.0',
  'duxt-wiki': '0.29.0'
};
const rebuild = guide([
  '@kirchdev/duxt-meilisearch',
  'Rebuild the index if the site serves Chinese.'
]);

it('names a companion that needs action and has no change file', () => {
  const release = { guides: { '0.30.0': rebuild }, changes: {}, versions };
  expect(noteProblems({ ...release, intoMain: true })).toEqual([
    expect.stringMatching(/duxt-meilisearch.*0\.30\.0\.md/)
  ]);
  // On `dev` the guide may land before the change file.
  expect(noteProblems({ ...release, intoMain: false })).toEqual([]);
});

const change = (names: string[], version = '0.30.0') =>
  [
    '---',
    ...names.map((name) => `${name}: patch`),
    '---',
    '',
    `See the [upgrade guide](https://github.com/kirchDev/duxt/blob/main/skills/upgrade-duxt/upgrades/${version}.md).`
  ].join('\n');

it('accepts a companion whose change file links the guide', () => {
  const release = { guides: { '0.30.0': rebuild }, versions, intoMain: true };
  const changes = { '.changeset/a.md': change(['duxt-meilisearch']) };
  expect(noteProblems({ ...release, changes })).toEqual([]);
  // A change file with another purpose does not stand in for the link.
  const unlinked = {
    '.changeset/a.md': "---\n'duxt-meilisearch': patch\n---\nFaster."
  };
  expect(noteProblems({ ...release, changes: unlinked })).toHaveLength(1);
});

it('expects no link for a bump-only companion, and refuses one', () => {
  const guides = {
    '0.30.0': guide(['@kirchdev/duxt-wiki', 'Bump only. Preview the footer.'])
  };
  const release = { guides, versions };
  expect(noteProblems({ ...release, changes: {}, intoMain: true })).toEqual([]);
  const changes = { '.changeset/a.md': change(['duxt-wiki']) };
  expect(noteProblems({ ...release, changes, intoMain: false })).toEqual([
    expect.stringMatching(/a\.md.*duxt-wiki.*bump-only/)
  ]);
});

it('reads every package of a row, linked or plain', () => {
  const release = {
    guides: {
      '0.30.0': guide([
        '[@kirchdev/duxt-meilisearch](https://example.com/a), @kirchdev/duxt-typesense',
        'Rebuild the index.'
      ])
    },
    versions,
    intoMain: true
  };
  expect(noteProblems({ ...release, changes: {} })).toEqual([
    expect.stringContaining('duxt-meilisearch:'),
    expect.stringContaining('duxt-typesense:')
  ]);
  const one = { '.changeset/a.md': change(['duxt-typesense']) };
  expect(noteProblems({ ...release, changes: one })).toEqual([
    expect.stringContaining('duxt-meilisearch:')
  ]);
  const both = {
    '.changeset/a.md': change(['duxt-meilisearch', 'duxt-typesense'])
  };
  expect(noteProblems({ ...release, changes: both })).toEqual([]);
});

it.each([
  ['a name without its scope', guide(['duxt-wiki', 'Bump only.']), 'duxt-wiki'],
  [
    'two names without a comma',
    guide(['@kirchdev/duxt-wiki @kirchdev/duxt', 'Bump only.']),
    '@kirchdev/duxt-wiki @kirchdev/duxt'
  ],
  [
    'a package bumpthis does not know',
    guide(['@kirchdev/duxt-wikis', 'Bump only.']),
    '@kirchdev/duxt-wikis'
  ],
  ['no package table', '# duxt family 0.30.0\n', 'package table']
])('refuses a guide with %s', (_case, markdown, named) => {
  const release = { guides: { '0.30.0': markdown }, changes: {}, versions };
  expect(noteProblems({ ...release, intoMain: false })).toEqual([
    expect.stringMatching(new RegExp(`^0\\.30\\.0\\.md: .*${named}`))
  ]);
});

it('reads only the package table of a guide', () => {
  const markdown = `${rebuild}\n\n| Setting | Before |\n| --- | --- |\n| a | b |\n`;
  const release = { guides: { '0.30.0': markdown }, changes: {}, versions };
  expect(noteProblems({ ...release, intoMain: false })).toEqual([]);
});

it.each([
  ['a missing guide', 'duxt-wiki', '0.31.0', /a\.md.*0\.31\.0\.md.*missing/],
  ['a guide without its row', 'duxt-wiki', '0.30.0', /a\.md.*duxt-wiki.*no row/]
])('refuses a change file that links %s', (_case, name, version, problem) => {
  const release = { guides: { '0.30.0': rebuild }, versions, intoMain: false };
  const changes = { '.changeset/a.md': change([name], version) };
  expect(noteProblems({ ...release, changes })).toEqual([
    expect.stringMatching(problem)
  ]);
});

it('asks only for guides newer than the companion', () => {
  const release = {
    guides: { '0.30.0': rebuild },
    changes: {},
    intoMain: true
  };
  const at = (version: string) =>
    noteProblems({
      ...release,
      versions: { ...versions, 'duxt-meilisearch': version }
    });
  // The release commit raises the version and removes the change files.
  expect(at('0.30.0')).toEqual([]);
  expect(at('0.30.1')).toEqual([]);
  expect(at('1.0.0')).toEqual([]);
  expect(at('0.9.0')).toHaveLength(1);
});

it('asks for nothing in a release without a guide', () => {
  const release = { guides: {}, versions, intoMain: true };
  const changes = {
    '.changeset/a.md': "---\n'duxt-wiki': patch\n---\nFaster."
  };
  expect(noteProblems({ ...release, changes: {} })).toEqual([]);
  expect(noteProblems({ ...release, changes })).toEqual([]);
});

it('leaves the notes of the core to its squash message', () => {
  const guides = { '0.30.0': guide(['@kirchdev/duxt', 'Check the header.']) };
  const release = { guides, changes: {}, versions, intoMain: true };
  expect(noteProblems(release)).toEqual([]);
});

const root = fileURLToPath(new URL('../../../', import.meta.url));
const read = (path: string) => readFileSync(root + path, 'utf8');

it('links the upgrade guide from every companion that needs action', () => {
  const markdown = (directory: string) =>
    (existsSync(root + directory) ? readdirSync(root + directory) : [])
      .filter((file) => file.endsWith('.md'))
      .map((file) => [file, read(`${directory}/${file}`)] as const);
  const guides = Object.fromEntries(
    markdown('skills/upgrade-duxt/upgrades').map(([file, text]) => [
      basename(file, '.md'),
      text
    ])
  );
  const components = [
    ...read('bumpthis.toml').matchAll(
      /^\[components\.([\w-]+)\]\npath = "(.+)"$/gm
    )
  ];
  expect(Object.keys(guides)).toContain('0.29.0');
  expect(components.map(([, name]) => name)).toContain('duxt-wiki');

  expect(
    noteProblems({
      guides,
      changes: Object.fromEntries(markdown('.changeset')),
      versions: Object.fromEntries(
        components.map(([, name, path]) => [
          name,
          JSON.parse(read(`${path}/package.json`)).version
        ])
      ),
      // Set by GitHub on a pull request, and empty everywhere else.
      intoMain: process.env.GITHUB_BASE_REF === 'main'
    })
  ).toEqual([]);
});

it('never reuses a cached result from dev for a pull request into main', () => {
  const task = (base: string) => {
    const plan = execFileSync(
      'pnpm',
      ['exec', 'turbo', 'run', 'test', '--filter=www', '--dry=json'],
      {
        cwd: root,
        encoding: 'utf8',
        env: { ...process.env, GITHUB_BASE_REF: base }
      }
    );
    const { tasks } = JSON.parse(plan) as {
      tasks: { taskId: string; hash: string; inputs: object }[];
    };
    return tasks.find(({ taskId }) => taskId === 'www#test')!;
  };
  const dev = task('dev');
  expect(task('dev').hash).toBe(dev.hash);
  expect(task('main').hash).not.toBe(dev.hash);
  expect(Object.keys(dev.inputs)).toEqual(
    expect.arrayContaining([
      '../../bumpthis.toml',
      '../../packages/duxt-wiki/package.json',
      '../../skills/upgrade-duxt/upgrades/0.29.0.md'
    ])
  );
});
