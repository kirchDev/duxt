import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import { changelogSectionType } from '../build/sections/sections-changelog';
import type { DuxtSectionOptions } from '../build/sections/sections-resolve';
import {
  duxtSectionInput,
  resolveGeneratedSections,
  sectionPages
} from '../build/sections/sections-resolve';

const parse = (artefact: string, options: DuxtSectionOptions = {}) =>
  changelogSectionType.parse(duxtSectionInput('CHANGELOG.md', artefact), {
    label: 'Releases',
    prefix: '/releases',
    options
  });

/** The layout the type asks for, given the declaration's own options. */
const layout = (options: DuxtSectionOptions = {}) =>
  typeof changelogSectionType.layout === 'function'
    ? changelogSectionType.layout(options)
    : changelogSectionType.layout;

/** The props of the first MDC block in a page, as the renderer will read them. */
const props = (body: string) => {
  const block = /^:{3,}[a-z-]+\n---\n([\s\S]*?)\n---\n/m.exec(body);

  return block ? parseYaml(block[1]!) : undefined;
};

function withTagHistory(
  commits: [name: string, ...tags: string[]][],
  observe: (root: string) => void
) {
  const root = mkdtempSync(join(tmpdir(), 'duxt-changelog-tags-'));
  const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args]);
  const commit = (name: string) =>
    git(
      '-c',
      `user.name=${name}`,
      '-c',
      `user.email=${name.toLowerCase()}@example.test`,
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-qm',
      name,
      '--allow-empty'
    );

  try {
    git('init', '-q');
    for (const [name, ...tags] of commits) {
      commit(name);
      for (const tag of tags) git('update-ref', `refs/tags/${tag}`, 'HEAD');
    }
    observe(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function changelogContributors(
  root: string,
  artefact: string,
  options: DuxtSectionOptions = {},
  tagComponent?: string | string[]
) {
  const input = { ...duxtSectionInput('CHANGELOG.md', artefact), root };
  const [entry] = resolveGeneratedSections([
    {
      path: 'docs',
      tagComponent,
      generated: [
        { type: 'changelog', label: 'Releases', path: 'CHANGELOG.md', options }
      ]
    }
  ]);
  const [overview] = sectionPages(entry!, changelogSectionType, input);
  return props(overview!.body).releases.map(
    (release: { contributors: unknown }) => release.contributors
  );
}

it('credits a shared release across an unrelated component tag', () => {
  withTagHistory(
    [
      ['Original', 'core-v1.2.0'],
      ['CoreWork'],
      ['CliWork', 'cli@v1.3.0'],
      ['Current', 'core@1.3.0'],
      ['Unreleased']
    ],
    (root) => {
      const artefact =
        '# core 1.3.0 (2026-03-01)\n\n# cli 1.3.0 (2026-02-01)\n\n# core 1.2.0 (2026-01-01)\n\n# docs 1.3.0 (2026-01-01)';
      expect(
        changelogContributors(root, artefact, {}, ['core', 'cli'])
      ).toEqual([
        [{ name: 'Current' }, { name: 'CliWork' }, { name: 'CoreWork' }],
        [{ name: 'CliWork' }, { name: 'CoreWork' }, { name: 'Original' }],
        [{ name: 'Original' }],
        undefined
      ]);
    }
  );
});

it('uses the first family member tagged for a version and allows a per-file selection', () => {
  withTagHistory(
    [
      ['Legacy', 'v0.5.0'],
      ['Prior', 'duxt@v0.17.0'],
      ['Core', 'duxt@v0.18.0'],
      ['Companion', 'duxt-typesense@v0.18.0'],
      ['PostHog', 'duxt-posthog@v0.18.0']
    ],
    (root) => {
      const artefact = '## v0.18.0\n\n## v0.17.0\n\n## v0.5.0';
      const family = ['duxt', 'duxt-typesense'];
      expect(changelogContributors(root, artefact, {}, family)).toEqual([
        [{ name: 'Core' }],
        [{ name: 'Prior' }],
        [{ name: 'Legacy' }]
      ]);
      expect(
        changelogContributors(
          root,
          '## v0.18.0',
          { tagComponent: 'duxt-posthog' },
          family
        )[0]?.[0]
      ).toEqual({ name: 'PostHog' });
      expect(changelogContributors(root, artefact)).toEqual([
        undefined,
        [{ name: 'Prior' }, { name: 'Legacy' }],
        [{ name: 'Legacy' }]
      ]);
    }
  );
});

it('uses custom tag namespaces and gives the exact plain tag priority without a component', () => {
  withTagHistory(
    [
      ['Plain', 'v1.2.0'],
      ['First', 'core/1.2.0'],
      ['Peer', 'peer/1.3.0', 'peer-v1.2.0'],
      ['Second', 'core/1.3.0']
    ],
    (root) => {
      expect(changelogContributors(root, '## 1.2.0')).toEqual([
        [{ name: 'Plain' }]
      ]);
      expect(
        changelogContributors(root, '# core 1.3.0\n\n# core 1.2.0', {
          tagTemplate: '{component}/{version}'
        })
      ).toEqual([
        [{ name: 'Second' }, { name: 'Peer' }],
        [{ name: 'First' }, { name: 'Plain' }]
      ]);
    }
  );
});

/** The shape release-please writes, minor and patch releases both. */
const CHANGELOG = `# Changelog

Everything that changed.

## [0.2.0](https://example.com/compare/v0.1.0...v0.2.0) (2026-02-01)

### Features

* a thing ([#12](https://example.com/12))
* a second thing

### Bug Fixes

* another thing

### [0.1.1](https://example.com/compare/v0.1.0...v0.1.1) (2026-01-15)

### Bug Fixes

* the first fix

## 0.1.0 (2026-01-01)

### Features

* the first release
`;

/**
 * A hand-kept changelog that writes its releases at the top level.
 *
 * The shape the two rendering paths have to agree on: `split` reads the
 * releases whatever level they sit at, so `flat` cannot quietly drop them.
 */
const HAND_KEPT = `# Changelog

# 1.1.0 (2026-02-01)

* a thing

# 1.0.0 (2026-01-01)

* the first release
`;

describe('the changelog type', () => {
  it('is published once, unversioned, in the original language', () => {
    // A changelog is the list of the versions and append-only, so the default
    // version's file already holds every release (#220). It is written once by
    // the release tool, in whatever language the project commits in.
    expect(changelogSectionType.versioning).toBe('global');
    expect(changelogSectionType.localisation).toBe('original');
  });

  it('requires its file where it is read, in the default version', () => {
    // Only the default version's CHANGELOG.md is read (#220), and the retired
    // per-version URLs redirect to what it builds — so a default without it
    // fails the build instead of redirecting to an overview nobody built.
    expect(changelogSectionType.artefact).toBe('required');
  });

  it('drops the old title a prepending tool left below its newest release', () => {
    const pages = parse(
      [
        '# 0.25.0 (2026-12-14)',
        '',
        '## Features',
        '',
        '- **mermaid:** open a diagram in the viewer',
        '',
        '# Changelog',
        '',
        '## [v0.24.1](https://example.com/compare) (2026-12-13)',
        '',
        '### Bug Fixes',
        '',
        '- **duxt:** give hero demos a reading width',
        ''
      ].join('\n')
    );

    expect(pages.map((page) => page.file)).toEqual([
      'index.md',
      '1.v0.25.0.md',
      '2.v0.24.1.md'
    ]);
    expect(pages[1]!.body).toContain('open a diagram in the viewer');
    expect(pages[1]!.body).not.toContain('Changelog');
  });

  it('gives the section an index page and one page per release', () => {
    expect(parse(CHANGELOG).map((page) => page.file)).toEqual([
      'index.md',
      '1.v0.2.0.md',
      '2.v0.1.1.md',
      '3.v0.1.0.md'
    ]);
  });

  it('publishes shared changelog releases in file order with qualified URLs', () => {
    const [overview, core, cli, ordinary] = parse(
      [
        '# core 1.3.0 (2026-02-03)',
        '## Bug fixes',
        '- A core fix',
        '# cli 1.3.0 (2026-02-03)',
        '## Bug Fixes',
        '- A CLI fix',
        '## v2.0.0 (2026-01-03)',
        '- An ordinary release'
      ].join('\n\n')
    );

    expect([core?.file, cli?.file, ordinary?.file]).toEqual([
      '1.core-v1.3.0.md',
      '2.cli-v1.3.0.md',
      '3.v2.0.0.md'
    ]);
    expect(overview!.body).toContain('release: "core v1.3.0"');
    expect(
      props(overview!.body).releases.map(
        ({ version, to }: { version: string; to: string }) => [version, to]
      )
    ).toEqual([
      ['core v1.3.0', '/releases/core-v1.3.0'],
      ['cli v1.3.0', '/releases/cli-v1.3.0'],
      ['v2.0.0', '/releases/v2.0.0']
    ]);
    expect(core!.body).toContain('title: "core v1.3.0"');
    expect(core!.body).toContain('A core fix');
    expect(cli!.body).toContain('A CLI fix');
  });

  it('orders the pages newest first', () => {
    const many = [
      '# Changelog',
      ...Array.from({ length: 12 }, (_, index) => `## 1.0.${11 - index}`)
    ].join('\n\n');

    // Zero-padded to the count, or `10` would sort before `2` and the log
    // would read out of order.
    expect(
      parse(many)
        .map((page) => page.file)
        .slice(1, 3)
    ).toEqual(['01.v1.0.11.md', '02.v1.0.10.md']);
  });

  it('sorts by semantic version, newest first, with or without the `v`', () => {
    const pages = parse(
      [
        '# Changelog',
        '## 0.9.0',
        '## [v0.10.0](https://example.com) (2026-02-01)',
        '## 0.1.0',
        '## v0.14.1'
      ].join('\n\n')
    );

    expect(pages.slice(1).map((page) => page.file)).toEqual([
      '1.v0.14.1.md',
      '2.v0.10.0.md',
      '3.v0.9.0.md',
      '4.v0.1.0.md'
    ]);
    expect(pages[1]!.body).toContain('title: "v0.14.1"');
    expect(pages[3]!.body).toContain('title: "v0.9.0"');
  });

  it('orders pre-releases by SemVer precedence, numeric identifiers as numbers', () => {
    const pages = parse(
      [
        '# Changelog',
        '## 1.0.0-rc.2',
        '## v1.0.0-rc.10',
        '## 1.0.0',
        '## 1.0.0-alpha',
        '## 1.0.0-alpha.1',
        '## 1.0.0-beta'
      ].join('\n\n')
    );

    expect(
      pages.slice(1).map((page) => /title: "([^"]+)"/.exec(page.body)?.[1])
    ).toEqual([
      'v1.0.0',
      'v1.0.0-rc.10',
      'v1.0.0-rc.2',
      'v1.0.0-beta',
      'v1.0.0-alpha.1',
      'v1.0.0-alpha'
    ]);
  });

  it('reads build metadata as a version, without letting it change the order', () => {
    const pages = parse(
      '# Changelog\n\n## 1.0.0+build.7\n\na\n\n## 2.0.0\n\nb\n'
    );
    const titles = pages
      .slice(1)
      .map((page) => /title: "([^"]+)"/.exec(page.body)?.[1]);

    expect(titles).toEqual(['v2.0.0', 'v1.0.0+build.7']);
    expect(pages[0]!.body).toContain('release: "v2.0.0"');
  });

  it('orders numeric identifiers past the safe integer range exactly', () => {
    const pages = parse(
      [
        '# Changelog',
        '## 1.0.0-nightly.1733184000000000001',
        '## 1.0.0-nightly.1733184000000000002',
        '## 9007199254740993.0.0',
        '## 9007199254740992.0.0'
      ].join('\n\n')
    );

    expect(
      pages.slice(1).map((page) => /title: "([^"]+)"/.exec(page.body)?.[1])
    ).toEqual([
      'v9007199254740993.0.0',
      'v9007199254740992.0.0',
      'v1.0.0-nightly.1733184000000000002',
      'v1.0.0-nightly.1733184000000000001'
    ]);
  });

  it('serves releases whose names fold alike at distinct URLs', () => {
    const pages = parse(
      '# Changelog\n\n## 1.0.0+build.7\n\na\n\n## 1.0.0-build.7\n\nb\n\n## 0.9.0\n\nc\n'
    );
    const files = pages.slice(1).map((page) => page.file);

    expect(new Set(files).size).toBe(files.length);
    // The release without build metadata keeps the URL it always had.
    expect(files).toContain('2.v1.0.0-build.7.md');
    expect(files).toContain('1.v1.0.0-build-build.7.md');
    expect(files).toContain('3.v0.9.0.md');
    // And the timeline links to each page, not twice to one.
    expect(pages[0]!.body).toContain('v1.0.0-build-build.7');
  });

  // Review of #184, round 3: a fallback never takes a URL another release
  // already holds on its own, whatever order the history lists them in.
  it("never hands a release's own URL to another as a fallback", () => {
    const urls = (changelog: string) =>
      Object.fromEntries(
        parse(changelog)
          .slice(1)
          .map((page) => [
            /title: "([^"]+)"/.exec(page.body)?.[1],
            page.file.replace(/^\d+\./, '').replace(/\.md$/, '')
          ])
      );
    const before = urls(
      '# Changelog\n\n## 1.0.0+build.7\n\na\n\n## 1.0.0+build-build.7\n\nb\n'
    );
    expect(before['v1.0.0+build-build.7']).toBe('v1.0.0-build-build.7');

    for (const changelog of [
      '# Changelog\n\n## 1.0.0+build.7\n\na\n\n## 1.0.0+build-build.7\n\nb\n\n## 1.0.0-build.7\n\nc\n',
      '# Changelog\n\n## 1.0.0-build.7\n\nc\n\n## 1.0.0+build-build.7\n\nb\n\n## 1.0.0+build.7\n\na\n'
    ]) {
      const after = urls(changelog);
      // The unrelated release keeps the URL it had.
      expect(after['v1.0.0+build-build.7']).toBe('v1.0.0-build-build.7');
      expect(after['v1.0.0-build.7']).toBe('v1.0.0-build.7');
      expect(after['v1.0.0+build.7']).toBe('v1.0.0-build-build.7-2');
    }
  });

  it('keeps releases that are no semantic version as written, order and label', () => {
    const pages = parse('# Changelog\n\n## 1.2\n\nb\n\n## 1.10\n\na\n');

    expect(pages[1]!.body).toContain('title: "1.2"');
    expect(pages[2]!.body).toContain('title: "1.10"');
  });

  it('prefixes a bare version so the ordering prefix is stripped', () => {
    // Content reads a file name of digits and dots as a version and stops
    // refining it, which would leave `1.` in the URL. See `segment`.
    const [, first] = parse(CHANGELOG);

    expect(first!.file).toBe('1.v0.2.0.md');
  });

  it('leaves a version that already says `v` alone', () => {
    const [, first] = parse('# Changelog\n\n## v2.0.0 (2026-03-01)\n\nnote\n');

    expect(first!.file).toBe('1.v2.0.0.md');
  });

  it('titles and dates each release from its own heading', () => {
    const [, first] = parse(CHANGELOG);

    expect(first!.body).toContain('title: "v0.2.0"');
    expect(first!.body).toContain('date: "2026-02-01"');
  });

  it('omits a date the heading does not carry', () => {
    const [, first] = parse('# Changelog\n\n## 3.0.0\n\nnote\n');

    expect(first!.body).not.toContain('date:');
  });

  it('keeps a custom release date verbatim on the overview and release page', () => {
    const [overview, release] = parse(
      '# 1.3.0 (February 03, 2026)\n\n- A fix\n'
    );

    expect(release?.body).toContain('releaseDateLabel: "February 03, 2026"');
    expect(release?.body).not.toContain('\ndate:');
    expect(props(overview!.body).releases[0]).toEqual({
      version: 'v1.3.0',
      to: '/releases/v1.3.0',
      releaseDateLabel: 'February 03, 2026',
      groups: []
    });
  });

  it.each([
    ['%B %d, %Y', 'February 29, 2028', 'February 30, 2028', '2028-02-29'],
    ['%d/%m/%Y', '03/02/2026', '3/2/2026', '2026-02-03'],
    ['%Y day %j', '2028 day 060', '2026 day 366', '2028-02-29'],
    ['%G-W%V-%u', '2026-W01-1', '2025-W53-1', '2025-12-29'],
    [
      '%A %^b %-d, %Y',
      'Tuesday FEB 3, 2026',
      'Monday FEB 3, 2026',
      '2026-02-03'
    ]
  ])(
    'decodes dates matching %s and keeps other dates as labels',
    (dateFormat, written, mismatch, date) => {
      const [overview, release, other] = parse(
        `# core 1.3.0 (${written})\n\n# core 1.2.0 (${mismatch})\n`,
        { dateFormat }
      );

      expect(release?.body).toContain(`date: "${date}"`);
      expect(release?.body).toContain(`releaseDateLabel: "${written}"`);
      expect(other?.body).not.toContain('\ndate:');
      expect(props(overview!.body).releases).toMatchObject([
        { date, releaseDateLabel: written },
        { releaseDateLabel: mismatch }
      ]);
      expect(props(overview!.body).releases[1]).not.toHaveProperty('date');
    }
  );

  it('rejects a date format that does not encode a complete day', () => {
    expect(() => layout({ dateFormat: '%B %Y' })).toThrow(/dateFormat/);
  });

  it('keeps one release out of the next', () => {
    const [, first] = parse(CHANGELOG);

    expect(first!.body).toContain('* a thing');
    expect(first!.body).not.toContain('* the first fix');
  });

  it('reads a patch release written one level down', () => {
    const patch = parse(CHANGELOG)[2]!;

    expect(patch.body).toContain('title: "v0.1.1"');
    expect(patch.body).toContain('* the first fix');
  });
});

/**
 * The presentation half: what the pages LOOK like, which is what a type's
 * layout and its components decide.
 */
describe('the changelog rendering', () => {
  it('renders the split history in a layout of its own', () => {
    // A layout name is public surface — renaming it is a `feat!:`.
    expect(layout()).toBe('changelog');
  });

  it('draws no page heading, because the shell draws it from the title', () => {
    // The header a written page gets is the header these pages get: the title
    // is in the frontmatter, and `pages/[...slug].vue` draws the `<h1>` for
    // every generated page whose body opens on no heading of its own.
    const [index, first] = parse(CHANGELOG);

    expect(index!.body).toContain('title: "Releases"');
    expect(index!.body).not.toContain('# Releases');
    expect(first!.body).toContain('title: "v0.2.0"');
    expect(first!.body).not.toContain('# 0.2.0');
  });

  it('groups a release by the file`s own headings, taken verbatim', () => {
    const [, first] = parse(CHANGELOG);

    expect(first!.body).toContain('::changelog-group');
    expect(first!.body).toContain('name: "Features"');
    expect(first!.body).toContain('name: "Bug Fixes"');
    // The entries stay Markdown inside the block, so search, `llms-full.txt`
    // and the copy button carry them as prose rather than as props.
    expect(first!.body).toContain('* a thing ([#12](https://example.com/12))');
  });

  it('counts the entries of each group', () => {
    const [, first] = parse(CHANGELOG);

    expect(first!.body).toMatch(/name: "Features"\ncount: 2/);
    expect(first!.body).toMatch(/name: "Bug Fixes"\ncount: 1/);
  });

  it('groups a patch release written one level down', () => {
    // Its own heading was `###`, so its groups are `###` too — the level is
    // read off the body rather than assumed.
    const patch = parse(CHANGELOG)[2]!;

    expect(patch.body).toContain('name: "Bug Fixes"');
    expect(patch.body).toContain('* the first fix');
  });

  it('promotes a heading below the group level, so none skips one', () => {
    const nested = [
      '## 1.0.0',
      '',
      '### Features',
      '',
      '#### A detail',
      '',
      '* a thing',
      ''
    ].join('\n');

    // The group is the page's `<h2>`, so what was under it lands at `###`.
    expect(parse(nested)[1]!.body).toContain('### A detail');
  });

  it('dates a release page and links the diff it was cut from', () => {
    const [, first, patch] = parse(CHANGELOG);

    // Frontmatter rather than a row the body opens on: both are provenance,
    // and the page draws them beside "Edit this page" — see `DuxtPageInfo`.
    expect(first!.body).toContain('date: "2026-02-01"');
    expect(first!.body).toContain(
      'compare: "https://example.com/compare/v0.1.0...v0.2.0"'
    );
    expect(patch!.body).toContain(
      'compare: "https://example.com/compare/v0.1.0...v0.1.1"'
    );
  });

  it('writes no compare key for a heading that carries no link', () => {
    // `## 0.1.0 (2026-01-01)` — a hand-kept heading, and the last of the three.
    const oldest = parse(CHANGELOG).at(-1)!;

    expect(oldest.body).toContain('date: "2026-01-01"');
    expect(oldest.body).not.toContain('compare:');
  });

  it('takes no compare link from a relative href', () => {
    // It would resolve against the site rendering the changelog rather than
    // the repository the file came from — a link to a page that does not exist.
    const relative = [
      '## [1.1.0](../compare/v1.0.0...v1.1.0) (2026-03-01)',
      '',
      '### Features',
      '',
      '* a thing',
      ''
    ].join('\n');

    const [, first] = parse(relative);

    expect(first!.body).toContain('date: "2026-03-01"');
    expect(first!.body).not.toContain('compare:');
  });

  it('leaves the prose before the first group where it is', () => {
    const noted = ['## 1.0.0', '', 'A note about this one.', ''].join('\n');

    const [, first] = parse(noted);

    expect(first!.body).toContain('A note about this one.');
    expect(first!.body).not.toContain('::changelog-group');
  });

  it('lists the releases on the index for the component to draw', () => {
    const [index] = parse(CHANGELOG);

    expect(index!.body).toContain('::changelog-releases');
    expect(props(index!.body)).toMatchObject({
      releases: [
        {
          version: 'v0.2.0',
          date: '2026-02-01',
          to: '/releases/v0.2.0',
          groups: [
            { name: 'Features', count: 2 },
            { name: 'Bug Fixes', count: 1 }
          ]
        },
        { version: 'v0.1.1', date: '2026-01-15', to: '/releases/v0.1.1' },
        { version: 'v0.1.0', date: '2026-01-01', to: '/releases/v0.1.0' }
      ]
    });
  });

  it('records the newest release on the index for the header badge', () => {
    const [index] = parse(CHANGELOG);

    expect(index!.body).toMatch(
      /^---\ntitle: "Releases"\nrelease: "v0.2.0"\n---/m
    );
  });

  it('quotes a date, which a plain one would reach the page as', () => {
    // YAML resolves `2026-02-01` to a timestamp under the schema remark-mdc
    // reads props with, and a `Date` in `<time :datetime>` prints the reader's
    // own timezone rather than the release day.
    const [index] = parse(CHANGELOG);

    expect(typeof props(index!.body).releases[0].date).toBe('string');
  });

  it('keeps the preamble on the index and drops the file`s own title', () => {
    const [index] = parse(CHANGELOG);

    expect(index!.body).toContain('Everything that changed.');
    expect(index!.body).not.toContain('# Changelog');
  });

  it('reads a changelog with no releases as the index alone', () => {
    const pages = parse('# Changelog\n\nNothing released yet.\n');

    expect(pages.map((page) => page.file)).toEqual(['index.md']);
    expect(pages[0]!.body).toContain('Nothing released yet.');
  });

  it('does not read a heading inside a fenced block as a release', () => {
    const fenced = [
      '# Changelog',
      '',
      '## 1.0.0 (2026-01-01)',
      '',
      '```md',
      '## 9.9.9 (2026-01-02)',
      '```',
      ''
    ].join('\n');

    expect(parse(fenced).map((page) => page.file)).toEqual([
      'index.md',
      '1.v1.0.0.md'
    ]);
  });

  it('does not read a heading inside a fenced block as a group', () => {
    const fenced = [
      '## 1.0.0',
      '',
      '```md',
      '### a heading in an example',
      '```',
      ''
    ].join('\n');

    const [, first] = parse(fenced);

    expect(first!.body).not.toContain('::changelog-group');
    expect(first!.body).toContain('### a heading in an example');
  });

  it('reads a release the file wrote at the top level', () => {
    // A release is a release at whatever level the file put it, and this is
    // the half that already read one — which is what makes the flat page
    // dropping the same headings the asymmetry rather than the policy.
    const pages = parse(HAND_KEPT);

    expect(pages.map((page) => page.file)).toEqual([
      'index.md',
      '1.v1.1.0.md',
      '2.v1.0.0.md'
    ]);
    expect(pages[0]!.body).not.toContain('# Changelog');
  });

  it('quotes every frontmatter value, so a colon cannot end the mapping', () => {
    // The failure `tests/frontmatter-yaml.test.ts` exists over, one layer up:
    // here the frontmatter is generated rather than written.
    const [index] = changelogSectionType.parse(
      duxtSectionInput('CHANGELOG.md', '# Changelog\n'),
      {
        label: 'Releases: the log',
        prefix: '/releases',
        options: {}
      }
    );

    expect(index!.body).toContain('title: "Releases: the log"');
  });
});

/**
 * The other granularity: the file as it stands, for a project that wants it
 * shown rather than turned into a section.
 */
describe('the flat changelog', () => {
  const flat = (artefact: string) => parse(artefact, { granularity: 'flat' });

  it('is one page, whatever the file holds', () => {
    expect(flat(CHANGELOG).map((page) => page.file)).toEqual(['index.md']);
  });

  it('renders the file unchanged, releases and all', () => {
    const [only] = flat(CHANGELOG);

    expect(only!.body).toContain('## [0.2.0]');
    expect(only!.body).toContain('### Features');
    expect(only!.body).toContain('* the first release');
    expect(only!.body).not.toContain('::changelog-group');
  });

  it('is an ordinary page, so it keeps the docs shell', () => {
    // No layout, and therefore the header, the breadcrumb, the table of
    // contents and the prev/next pair the docs shell draws — which is the
    // whole point of asking for the file as it stands.
    expect(layout({ granularity: 'flat' })).toBeUndefined();
  });

  it('draws no heading of its own, because the page draws one', () => {
    const [only] = flat(CHANGELOG);

    expect(only!.body).toContain('title: "Releases"');
    expect(only!.body).not.toContain('# Changelog');
    expect(only!.body).not.toContain('# Releases');
  });

  it('keeps every release heading the file wrote at the top level', () => {
    // The file's own title goes, because the page draws one from `title`. The
    // releases beside it are the file, and dropping them would leave the mode
    // that exists to render the file untouched printing one unbroken run of
    // bullets with no release boundaries in it at all.
    const [only] = flat(HAND_KEPT);

    expect(only!.body).not.toContain('# Changelog');
    expect(only!.body).toContain('# 1.1.0 (2026-02-01)');
    expect(only!.body).toContain('# 1.0.0 (2026-01-01)');
  });

  it('drops no heading from a file that opens on a release', () => {
    // Nothing precedes the first release, so there is no title to take: the
    // rule is the file's own title, not the first `#` in it.
    const [only] = flat('# 1.0.0 (2026-01-01)\n\n* the first release\n');

    expect(only!.body).toContain('# 1.0.0 (2026-01-01)');
  });

  it('keeps the first heading of a shared changelog with a custom date', () => {
    const heading = '# core 1.3.0 (February 03, 2026)';
    const [only] = flat(`${heading}\n\n## Bug fixes\n\n- A fix\n`);

    expect(only!.body).toContain(heading);
    expect(only!.body).toContain('## Bug fixes');
  });

  it('names a granularity it does not have', () => {
    expect(() => parse(CHANGELOG, { granularity: 'timeline' })).toThrow(
      /granularity/
    );
  });

  it('names an option it does not read', () => {
    // A key one character from the one that works fails exactly as a value one
    // character from the one that works does, and the build is the last place
    // that can say so either way.
    expect(() => parse(CHANGELOG, { granularty: 'flat' })).toThrow(
      /granularty/
    );
  });

  it('names it wherever the options are read first', () => {
    // The layout question reaches the options before the parser does on a
    // section that is never built, so both entry points have to ask.
    expect(() => layout({ granularty: 'flat' })).toThrow(/granularty/);
  });

  it.each([
    'tags/{component}',
    '../v{version}',
    'v{ver}',
    '{version}/{version}'
  ])('rejects the invalid Git tag template %s', (tagTemplate) =>
    expect(() => layout({ tagTemplate })).toThrow(/tagTemplate/)
  );
});

describe('a heading that reads like a release but is not one', () => {
  /** The warnings one parse collected, in order. */
  const warningsOf = (artefact: string, options: DuxtSectionOptions = {}) => {
    const warnings: string[] = [];

    changelogSectionType.parse(duxtSectionInput('CHANGELOG.md', artefact), {
      label: 'Releases',
      prefix: '/releases',
      options,
      warn: (message) => warnings.push(message)
    });

    return warnings;
  };

  it('names a version heading the parser did not take', () => {
    // The tolerance has a silent edge: a heading `RELEASE` does not match is
    // prose, its lines fold into the release above it, and the release it was
    // meant to be never becomes a page. Nothing used to say so.
    const warnings = warningsOf(`# Changelog

## 1.4.0 (2026-02-01)

* a thing

## 1.3 (Feb 2026)

* an older thing
`);

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/"1\.3 \(Feb 2026\)"/);
    expect(warnings[0]).toMatch(/line 7/);
  });

  it('names the Keep a Changelog form that carries no link', () => {
    // `[1.2.3]` without a `(…)` after it survives the link strip with its
    // brackets on, so the version regex never sees a version.
    const warnings = warningsOf(`# Changelog

## [1.2.3] - 2026-01-01

* a thing
`);

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/\[1\.2\.3\]/);
  });

  it('leaves an ordinary group heading alone', () => {
    // `### 3 breaking changes` begins with a digit and is not a near miss —
    // the test is a DOTTED number, which is what a version looks like.
    expect(
      warningsOf(`# Changelog

## 1.4.0 (2026-02-01)

### 3 breaking changes

* a thing
`)
    ).toEqual([]);
  });

  it('says nothing about a file whose releases all parse', () => {
    expect(warningsOf(CHANGELOG)).toEqual([]);
  });

  it('says nothing at all when the file is rendered flat', () => {
    // Flat mode never looks for a release heading, so it has no near miss to
    // report — the file is published exactly as it was written.
    expect(warningsOf(CHANGELOG, { granularity: 'flat' })).toEqual([]);
  });
});
