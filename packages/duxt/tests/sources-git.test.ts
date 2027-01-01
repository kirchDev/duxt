import { describe, expect, it, vi } from 'vitest';

const asked = vi.hoisted(() => [] as string[]);

vi.mock('node:child_process', () => ({
  execFileSync: (_command: string, args: string[]) => {
    const url = args.at(-1) ?? '';
    asked.push(url);

    // An unreachable remote: git exits non-zero and says why on stderr.
    if (url.endsWith('/offline')) {
      throw Object.assign(new Error('Command failed: git ls-remote'), {
        status: 128,
        stderr:
          "fatal: unable to access 'https://github.com/acme/offline/': " +
          'Could not resolve host: github.com\n'
      });
    }

    // A release-please monorepo that adopted component tags after a history
    // of plain ones, and tags a second package beside the first.
    if (url.endsWith('/monorepo')) {
      return [
        'deadbeef\trefs/tags/v0.3.4',
        'deadbeef\trefs/tags/v0.4.0',
        'deadbeef\trefs/tags/duxt@v0.5.0',
        'deadbeef\trefs/tags/duxt-v0.5.1',
        'deadbeef\trefs/tags/duxt@v0.5.1-rc.1',
        'deadbeef\trefs/tags/duxt-typesense-v0.9.0',
        'deadbeef\trefs/tags/nightly'
      ].join('\n');
    }

    // A family released on one linked version line: every member tagged at
    // v0.10.0, then a typesense-only v0.10.1, beside an unrelated package.
    if (url.endsWith('/family')) {
      return [
        'deadbeef\trefs/tags/v0.4.0',
        'deadbeef\trefs/tags/duxt-typesense@v0.10.0',
        'deadbeef\trefs/tags/duxt@v0.10.0',
        'deadbeef\trefs/tags/duxt-meilisearch@v0.10.0',
        'deadbeef\trefs/tags/duxt-typesense@v0.10.1',
        'deadbeef\trefs/tags/other@v9.0.0'
      ].join('\n');
    }

    // Two lines before 1.0 and two after it, each with patches.
    if (url.endsWith('/lines')) {
      return [
        'v0.5.0',
        'v0.5.3',
        'v0.6.0',
        'v0.6.4',
        'v1.0.0',
        'v1.9.2',
        'v2.0.0',
        'v2.4.1'
      ]
        .map((tag) => `deadbeef\trefs/tags/${tag}`)
        .join('\n');
    }

    return url.endsWith('/legacy')
      ? 'deadbeef\trefs/tags/v0.2.0\n'
      : url.endsWith('/empty')
        ? 'deadbeef\trefs/tags/nightly\n'
        : url.endsWith('/releases')
          ? [
              'deadbeef\trefs/tags/v2.1.0',
              'deadbeef\trefs/tags/v2.0.1',
              'deadbeef\trefs/tags/v1.4.2',
              'deadbeef\trefs/tags/v1.4.0-rc.1',
              'deadbeef\trefs/tags/v1.3.4',
              'deadbeef\trefs/tags/nightly'
            ].join('\n')
          : 'deadbeef\trefs/tags/v0.2.0\ndeadbeef\trefs/tags/v0.3.0\n';
  }
}));

import { resolveLatestRefs } from '../build/sources/sources-git';
import { resolveSources } from '../build/sources/sources-resolve';

describe('resolveLatestRefs', () => {
  it('asks git once for every module of a build, and again after a restart', async () => {
    // Nuxt gives each module its own copy of this file.
    const copies: (typeof import('../build/sources/sources-git'))[] = [];
    for (let module = 0; module < 3; module++) {
      vi.resetModules();
      copies.push(await import('../build/sources/sources-git'));
    }
    expect(new Set(copies.map((copy) => copy.resolveLatestRefs)).size).toBe(3);
    const read = () =>
      copies.map((copy) =>
        copy.resolveLatestRefs([{ repo: 'acme/once', refs: ['latest'] }])
      );

    asked.length = 0;
    expect(new Set(read().map((found) => JSON.stringify(found))).size).toBe(1);
    expect(asked).toHaveLength(1);

    copies[0]!.forgetSourceTags();
    read();
    expect(asked).toHaveLength(2);
  });

  it('keeps a latest ref default and labels it with its concrete tag', () => {
    const [source] = resolveLatestRefs([
      {
        repo: 'acme/legacy',
        refs: [
          {
            tag: 'latest',
            default: true,
            status: 'maintained',
            locales: ['en']
          },
          { tag: 'v0.2.0', status: 'maintained' },
          { tag: 'v0.1.0', status: 'deprecated' }
        ]
      }
    ]);

    expect(source!.refs).toEqual([
      {
        tag: 'v0.2.0',
        default: true,
        status: 'maintained',
        locales: ['en']
      },
      { tag: 'v0.1.0', status: 'deprecated' }
    ]);
    expect(resolveSources([source!])[0]!.version).toBe('v0.2.0');
  });

  it('follows latest to the tenth candidate of a release', () => {
    const tags = ['v1.2.0', 'v2.0.0-rc.9', 'v2.0.0-rc.10'];
    const [source] = resolveLatestRefs(
      [{ repo: 'acme/docs', refs: ['latest'] }],
      () => ({ tags })
    );

    expect(source!.refs).toEqual([{ tag: 'v2.0.0-rc.10' }]);
  });

  it('keeps an explicit release once latest moves past it', () => {
    const [source] = resolveLatestRefs([
      {
        repo: 'acme/docs',
        statusDefaults: { latest: 'current' },
        refs: [
          { tag: 'latest', default: true },
          { tag: 'v0.3.0' },
          { tag: 'v0.2.0', status: 'maintained' }
        ]
      }
    ]);

    expect(source!.refs).toEqual([
      {
        tag: 'v0.3.0',
        default: true,
        status: 'current'
      },
      { tag: 'v0.2.0', status: 'maintained' }
    ]);
  });

  it('discovers every stable semver release and defaults to the newest one', () => {
    const [source] = resolveLatestRefs([
      { repo: 'acme/releases', releases: { select: 'all' } }
    ]);

    expect(source!.refs).toEqual([
      { tag: 'v2.1.0' },
      { tag: 'v2.0.1' },
      { tag: 'v1.4.2' },
      { tag: 'v1.3.4' }
    ]);
  });

  it('includes the minimum version and newer releases in SemVer order', () => {
    const [source] = resolveLatestRefs([
      {
        repo: 'acme/family',
        tagComponent: ['duxt', 'duxt-typesense', 'duxt-meilisearch'],
        releases: { select: 'all', min: 'v0.10.0' }
      }
    ]);

    expect(source!.refs).toEqual([
      { tag: 'duxt-typesense@v0.10.1' },
      { tag: 'duxt@v0.10.0' }
    ]);
  });

  it('applies the minimum to pre-releases even when they are enabled', () => {
    const [source] = resolveLatestRefs([
      {
        repo: 'acme/monorepo',
        tagComponent: 'duxt',
        releases: { select: 'all', prereleases: true, min: '0.5.1' }
      }
    ]);

    expect(source!.refs).toEqual([{ tag: 'duxt-v0.5.1' }]);
  });

  it('filters line redirects at the minimum and still publishes explicit refs', () => {
    const [source] = resolveLatestRefs([
      {
        repo: 'acme/lines',
        releases: { select: 'line', min: 'v0.6.4' },
        refs: [{ tag: 'v0.5.3', label: 'legacy' }]
      }
    ]);

    expect(source!.refs).toEqual([
      { tag: 'v2.4.1', label: '2.x' },
      { tag: 'v1.9.2', label: '1.x' },
      { tag: 'v0.6.4', label: '0.6.x' },
      { tag: 'v0.5.3', label: 'legacy' }
    ]);
    expect(source!.releaseAliases).toEqual({
      'v2.4.1': ['v2.4.1', 'v2.0.0'],
      'v1.9.2': ['v1.9.2', 'v1.0.0'],
      'v0.6.4': ['v0.6.4']
    });
  });

  it.each(['v1.2', 'latest', ''])(
    'rejects invalid releases.min %j before reading tags',
    (min) => {
      expect(() =>
        resolveLatestRefs([
          { repo: 'acme/offline', releases: { select: 'all', min } }
        ])
      ).toThrow(/releases\.min.*acme\/offline.*SemVer/);
    }
  );

  it('names the minimum when all releases are older than it', () => {
    expect(() =>
      resolveLatestRefs([
        { repo: 'acme/releases', releases: { select: 'all', min: 'v3.0.0' } }
      ])
    ).toThrow(/no SemVer tags.*releases\.min "v3\.0\.0"/);
  });

  it('keeps one newest stable release per selected line', () => {
    const [minor] = resolveLatestRefs([
      { repo: 'acme/releases', releases: { select: 'minor' } }
    ]);
    const [major] = resolveLatestRefs([
      { repo: 'acme/releases', releases: { select: 'major' } }
    ]);

    expect(minor!.refs).toEqual([
      { tag: 'v2.1.0' },
      { tag: 'v2.0.1' },
      { tag: 'v1.4.2' },
      { tag: 'v1.3.4' }
    ]);
    expect(major!.refs).toEqual([{ tag: 'v2.1.0' }, { tag: 'v1.4.2' }]);
  });

  it('keeps one release per SemVer line: a major from 1.0, a minor before', () => {
    const [source] = resolveLatestRefs([
      { repo: 'acme/lines', releases: { select: 'line' } }
    ]);

    expect(source!.refs).toEqual([
      { tag: 'v2.4.1', label: '2.x' },
      { tag: 'v1.9.2', label: '1.x' },
      { tag: 'v0.6.4', label: '0.6.x' },
      { tag: 'v0.5.3', label: '0.5.x' }
    ]);
    // `major` folds every 0.x release into one line; `line` does not.
    const [major] = resolveLatestRefs([
      { repo: 'acme/lines', releases: { select: 'major' } }
    ]);
    expect(major!.refs).toEqual([
      { tag: 'v2.4.1' },
      { tag: 'v1.9.2' },
      { tag: 'v0.6.4' }
    ]);
  });

  it('names every line from one label template', () => {
    const [line] = resolveLatestRefs([
      { repo: 'acme/lines', releases: { select: 'line', label: 'v{line}' } }
    ]);
    const [minor] = resolveLatestRefs([
      { repo: 'acme/releases', releases: { select: 'minor', label: '{line}' } }
    ]);

    expect(line!.refs!.map((ref) => (ref as { label: string }).label)).toEqual([
      'v2',
      'v1',
      'v0.6',
      'v0.5'
    ]);
    expect(minor!.refs).toContainEqual({ tag: 'v1.4.2', label: '1.4' });
  });

  it('refuses a label template where nothing is grouped', () => {
    expect(() =>
      resolveLatestRefs([
        { repo: 'acme/lines', releases: { select: 'all', label: '{line}.x' } }
      ])
    ).toThrow(/label.*all/i);
  });

  it('keeps the line label beneath an explicit ref for its tag', () => {
    const [source] = resolveLatestRefs([
      {
        repo: 'acme/lines',
        releases: { select: 'line' },
        refs: [
          { tag: 'v1.9.2', status: 'deprecated' },
          { tag: 'v0.5.3', label: 'legacy' }
        ]
      }
    ]);

    expect(source!.refs).toContainEqual({
      tag: 'v1.9.2',
      label: '1.x',
      status: 'deprecated'
    });
    expect(source!.refs).toContainEqual({ tag: 'v0.5.3', label: 'legacy' });
  });

  it("records each line's releases for the redirects", () => {
    const [source] = resolveLatestRefs([
      { repo: 'acme/lines', releases: { select: 'line' } }
    ]);

    expect(source!.releaseAliases).toEqual({
      'v2.4.1': ['v2.4.1', 'v2.0.0'],
      'v1.9.2': ['v1.9.2', 'v1.0.0'],
      'v0.6.4': ['v0.6.4', 'v0.6.0'],
      'v0.5.3': ['v0.5.3', 'v0.5.0']
    });
    // Every release is its own version under `all`: nothing to redirect.
    const [all] = resolveLatestRefs([
      { repo: 'acme/lines', releases: { select: 'all' } }
    ]);
    expect(all!.releaseAliases).toBeUndefined();
  });

  it('gives `latest` the name of the line it falls in', () => {
    const [source] = resolveLatestRefs([
      {
        repo: 'acme/lines',
        releases: { select: 'line' },
        refs: [{ tag: 'latest', default: true }]
      }
    ]);

    expect(source!.refs).toContainEqual(
      expect.objectContaining({ tag: 'v2.4.1', label: '2.x', default: true })
    );
    expect(
      source!.refs!.filter((ref) => (ref as { tag?: string }).tag === 'v2.4.1')
    ).toHaveLength(1);
  });

  it('only includes prereleases when explicitly requested', () => {
    const [source] = resolveLatestRefs([
      { repo: 'acme/releases', releases: { select: 'all', prereleases: true } }
    ]);

    expect(source!.refs).toContainEqual({ tag: 'v1.4.0-rc.1' });
  });

  it('lets an explicit discovered tag override its generated metadata', () => {
    const [source] = resolveLatestRefs([
      {
        repo: 'acme/releases',
        releases: { select: 'major' },
        refs: [{ tag: 'v1.4.2', label: 'v1', status: 'maintained' }]
      }
    ]);

    expect(source!.refs).toEqual([
      { tag: 'v2.1.0' },
      { tag: 'v1.4.2', label: 'v1', status: 'maintained' }
    ]);
  });

  it('lets sourceOptions.defaultRef override discovery default', () => {
    const [source] = resolveLatestRefs([
      { repo: 'acme/releases', releases: { select: 'major' } }
    ]);

    expect(
      resolveSources([source!], { defaultRef: 'v1.4.2' })
        .filter((entry) => entry.isDefault)
        .map((entry) => entry.ref)
    ).toEqual(['v1.4.2']);
  });

  it('uses the newest selected stable release when no default is explicit', () => {
    const [source] = resolveLatestRefs([
      { repo: 'acme/releases', releases: { select: 'major' } }
    ]);

    expect(
      resolveSources([source!]).find((entry) => entry.isDefault)?.ref
    ).toBe('v2.1.0');
  });

  it('names the source and selection when discovery finds no semver tags', () => {
    expect(() =>
      resolveLatestRefs([{ repo: 'acme/empty', releases: { select: 'all' } }])
    ).toThrow(/all.*acme\/empty.*no SemVer/i);
  });

  it('blames git, not the ref, when the tags could not be read at all', () => {
    expect(() =>
      resolveLatestRefs([
        { repo: 'acme/offline', refs: [{ tag: 'latest', default: true }] }
      ])
    ).toThrow(/acme\/offline.*git.*Could not resolve host/is);

    expect(() =>
      resolveLatestRefs([
        { repo: 'acme/offline', refs: [{ tag: 'latest', default: true }] }
      ])
    ).not.toThrow(/Name a tag explicitly/i);
  });

  it('blames git, not the selection, when discovery cannot read the tags', () => {
    expect(() =>
      resolveLatestRefs([
        { repo: 'acme/offline', releases: { select: 'minor' } }
      ])
    ).toThrow(/minor.*acme\/offline.*git.*Could not resolve host/is);

    expect(() =>
      resolveLatestRefs([
        { repo: 'acme/offline', releases: { select: 'minor' } }
      ])
    ).not.toThrow(/no SemVer tags/i);
  });

  it('resolves latest across every component when a source names none', () => {
    const [source] = resolveLatestRefs([
      { repo: 'acme/monorepo', refs: [{ tag: 'latest', default: true }] }
    ]);

    expect(source!.refs).toEqual([
      expect.objectContaining({ tag: 'duxt-typesense-v0.9.0' })
    ]);
  });

  it("resolves latest within one component's tags", () => {
    const [source] = resolveLatestRefs([
      {
        repo: 'acme/monorepo',
        tagComponent: 'duxt',
        refs: [{ tag: 'latest', default: true }, { tag: 'v0.3.4' }]
      }
    ]);

    expect(source!.refs).toEqual([
      expect.objectContaining({ tag: 'duxt-v0.5.1', default: true }),
      { tag: 'v0.3.4' }
    ]);
    expect(resolveSources([source!])[0]).toMatchObject({
      ref: 'duxt-v0.5.1',
      version: 'v0.5.1'
    });
  });

  it("discovers one component's releases, plain history included", () => {
    const [source] = resolveLatestRefs([
      {
        repo: 'acme/monorepo',
        tagComponent: 'duxt',
        releases: { select: 'minor' }
      }
    ]);

    // The plain tags are the package's releases from before the repository
    // adopted component tags; another component's tags are never its own.
    expect(source!.refs).toEqual([
      { tag: 'duxt-v0.5.1' },
      { tag: 'v0.4.0' },
      { tag: 'v0.3.4' }
    ]);
  });

  it('keeps a plain-tag repository unchanged under a component', () => {
    const [source] = resolveLatestRefs([
      {
        repo: 'acme/legacy',
        tagComponent: 'duxt',
        refs: [{ tag: 'latest', default: true }]
      }
    ]);

    expect(source!.refs).toEqual([expect.objectContaining({ tag: 'v0.2.0' })]);
  });

  it('names the component when none of its tags exist', () => {
    expect(() =>
      resolveLatestRefs([
        {
          repo: 'acme/empty',
          tagComponent: 'duxt',
          refs: [{ tag: 'latest', default: true }]
        }
      ])
    ).toThrow(/acme\/empty.*"duxt"/is);
  });

  it('resolves latest across a family of components', () => {
    // A companion-only release moves the family forward, so its docs reach the
    // canonical edition without waiting for the layer's next release.
    const [source] = resolveLatestRefs([
      {
        repo: 'acme/family',
        tagComponent: ['duxt', 'duxt-typesense', 'duxt-meilisearch'],
        refs: [{ tag: 'latest', default: true }]
      }
    ]);

    expect(source!.refs).toEqual([
      expect.objectContaining({ tag: 'duxt-typesense@v0.10.1', default: true })
    ]);
  });

  it('publishes a version the family shares once, from the first name', () => {
    const [source] = resolveLatestRefs([
      {
        repo: 'acme/family',
        tagComponent: ['duxt', 'duxt-typesense', 'duxt-meilisearch'],
        releases: { select: 'all' }
      }
    ]);

    // v0.10.0 carries three tags and is one release; an unrelated package's
    // tags never join the family.
    expect(source!.refs).toEqual([
      { tag: 'duxt-typesense@v0.10.1' },
      { tag: 'duxt@v0.10.0' },
      { tag: 'v0.4.0' }
    ]);
  });

  it('names every component of a family that has no tags', () => {
    expect(() =>
      resolveLatestRefs([
        {
          repo: 'acme/empty',
          tagComponent: ['duxt', 'duxt-typesense'],
          refs: [{ tag: 'latest', default: true }]
        }
      ])
    ).toThrow(/"duxt", "duxt-typesense"/);
  });

  it('reports a refused repository URL as the refusal it is', () => {
    expect(() =>
      resolveLatestRefs([
        {
          repo: 'ftp://example.invalid/docs',
          refs: [{ tag: 'latest', default: true }]
        }
      ])
    ).toThrow(/refusing to read tags/i);
  });
});
