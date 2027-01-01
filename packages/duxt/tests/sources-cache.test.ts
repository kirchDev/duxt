import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DuxtSource } from '../build/sources/sources-resolve';
import {
  duxtRemoteCacheEntries,
  duxtSourcesCache,
  duxtSourcesCacheKey,
  duxtSourcesCachePaths,
  runDuxtSourcesCacheCli
} from '../build/sources/sources-cache';

/**
 * The key a CI run may cache `.data/content` under, and when it may not.
 *
 * Content downloads every remote source into a directory named for the
 * repository AND the ref, so what the cache holds is a function of the RESOLVED
 * source list and of nothing else. A key over `pnpm-lock.yaml` would be wrong
 * in both directions — it moves when no source did, and it stands still when a
 * `latest` tag moves underneath it.
 *
 * Both halves are checked here because neither is visible anywhere else: a
 * wrong key is a cache that silently never hits (or worse, one that hits when
 * the source list has moved on), and the public-only rule is a security
 * property that no build failure would ever report.
 */

const key = (sources: DuxtSource[]) => duxtSourcesCacheKey(sources).key;

describe('duxtRemoteCacheEntries', () => {
  it('lists one entry per repository and ref, not per collection', () => {
    // Five locales over two refs is ten collections and two downloads —
    // Content clones a repository once per ref, whatever reads it afterwards.
    const entries = duxtRemoteCacheEntries([
      {
        repo: 'kirchDev/duxt',
        path: 'docs',
        refs: [{ tag: 'v0.2.0' }, { branch: 'main' }],
        locales: ['en-GB', 'de', 'es', 'fr', 'pt']
      }
    ]);

    expect(entries).toEqual([
      { url: 'https://github.com/kirchDev/duxt', ref: 'branch:main' },
      { url: 'https://github.com/kirchDev/duxt', ref: 'tag:v0.2.0' }
    ]);
  });

  it('keeps a tag and a branch of the same name apart', () => {
    const entries = duxtRemoteCacheEntries([
      { repo: 'o/r', path: 'docs', refs: [{ tag: 'release' }] },
      { repo: 'o/r', path: 'other', refs: [{ branch: 'release' }] }
    ]);

    expect(entries.map((entry) => entry.ref)).toEqual([
      'branch:release',
      'tag:release'
    ]);
  });

  it('ignores a source read off disk, origin and all', () => {
    // `origin` names a repository for the edit links. Nothing is downloaded for
    // it, so nothing about it belongs in a key over the download cache.
    expect(
      duxtRemoteCacheEntries([
        { path: 'docs', origin: { repo: 'kirchDev/duxt', ref: 'main' } }
      ])
    ).toEqual([]);
  });

  it('reads a ref a locale overrides for itself', () => {
    // A translation maintained in its own repository at its own tag is a
    // second download, and the key has to move when that tag does.
    const entries = duxtRemoteCacheEntries([
      {
        repo: 'o/r',
        path: 'docs',
        refs: [{ tag: 'v1.0.0' }],
        locales: [
          'en',
          { locale: 'de', repo: 'o/r-de', ref: { tag: 'v0.9.0' } }
        ]
      }
    ]);

    expect(entries).toEqual([
      { url: 'https://github.com/o/r', ref: 'tag:v1.0.0' },
      { url: 'https://github.com/o/r-de', ref: 'tag:v0.9.0' }
    ]);
  });
});

describe('duxtSourcesCacheKey', () => {
  const remote: DuxtSource[] = [
    { repo: 'o/r', path: 'docs', refs: [{ tag: 'v1.0.0' }] }
  ];

  it('moves when a resolved tag moves', () => {
    expect(key(remote)).not.toBe(
      key([{ repo: 'o/r', path: 'docs', refs: [{ tag: 'v1.1.0' }] }])
    );
  });

  it('stands still when only the order of the list changes', () => {
    const a: DuxtSource[] = [
      { repo: 'o/a', path: 'docs', refs: [{ tag: 'v1.0.0' }] },
      { repo: 'o/b', path: 'docs', refs: [{ branch: 'main' }] }
    ];

    expect(key(a)).toBe(key([...a].reverse()));
  });

  it('stands still when something that downloads nothing changes', () => {
    // A slug, a status and a label are theme decisions. Re-downloading five
    // repositories because a badge changed colour is the cost this exists to
    // avoid.
    expect(key(remote)).toBe(
      key([
        {
          repo: 'o/r',
          path: 'docs',
          slug: 'docs',
          status: 'deprecated',
          refs: [{ tag: 'v1.0.0', label: 'One' }]
        }
      ])
    );
  });

  it('refuses an unresolved `latest`, which would outlive the tag it names', () => {
    // The whole reason the key is taken over the RESOLVED list: `latest` is the
    // same five characters at v1.0.0 and at v2.0.0, so a key holding it would
    // restore last release's checkout for this release's build.
    expect(() =>
      duxtSourcesCacheKey([
        { repo: 'o/r', path: 'docs', refs: [{ tag: 'latest' }] }
      ])
    ).toThrow(/latest/);
  });
});

describe('what may be cached at all', () => {
  it('declines a list with nothing remote in it', () => {
    const result = duxtSourcesCacheKey([{ path: 'docs' }]);

    expect(result.cacheable).toBe(false);
    expect(result.key).toBe('');
    expect(result.reason).toMatch(/no remote source/i);
  });

  it('accepts an ordinary public repository', () => {
    const result = duxtSourcesCacheKey([
      { repo: 'kirchDev/duxt', path: 'docs', refs: [{ branch: 'main' }] }
    ]);

    expect(result.cacheable).toBe(true);
    expect(result.reason).toBeUndefined();
    expect(result.key).toMatch(/^duxt-content-v3-[0-9a-f]{64}$/);
  });

  it('declines an SSH remote, which is an authenticated one', () => {
    for (const repo of [
      'git@github.com:o/r.git',
      'ssh://git@github.com/o/r.git'
    ]) {
      const result = duxtSourcesCacheKey([
        { repo, path: 'docs', refs: [{ branch: 'main' }] }
      ]);

      expect(result.cacheable).toBe(false);
      expect(result.key).toBe('');
      expect(result.reason).toContain('github.com');
      expect(result.reason).toMatch(/not a public/);
    }
  });

  it('declines a URL carrying credentials', () => {
    const result = duxtSourcesCacheKey([
      {
        repo: 'https://x-access-token:secret@github.com/o/r.git',
        path: 'docs',
        refs: [{ branch: 'main' }]
      }
    ]);

    expect(result.cacheable).toBe(false);
    expect(result.key).toBe('');
    // The reason is printed into a CI log, so it names the source WITHOUT the
    // credential that made it private.
    expect(result.reason).not.toContain('secret');
    expect(result.reason).toContain('github.com/o/r');
  });

  it('declines the whole list for one private source, never part of it', () => {
    // A partial cache would be the worst of both: the restore still exposes a
    // checkout to every reader of the cache, and the build still downloads.
    const result = duxtSourcesCacheKey([
      { repo: 'o/public', path: 'docs', refs: [{ branch: 'main' }] },
      {
        repo: 'git@github.com:o/private.git',
        path: 'docs',
        refs: [{ branch: 'main' }]
      }
    ]);

    expect(result.cacheable).toBe(false);
  });

  it('declines a private repository a locale override names inside a ref', () => {
    // The override is downloaded like any other repository, so the privacy
    // check has to see it — not only the source-level `repo` and `locales`.
    const result = duxtSourcesCacheKey([
      {
        repo: 'o/public',
        path: 'docs',
        refs: [
          {
            tag: 'v1.0.0',
            locales: [
              {
                locale: 'en',
                repo: 'https://x-access-token:secret@github.com/o/private.git'
              }
            ]
          }
        ]
      }
    ] as DuxtSource[]);

    expect(result.cacheable).toBe(false);
    expect(result.reason).not.toContain('secret');
  });
});

describe('what the cache is allowed to hold', () => {
  it('names one folder per download, and never the directory they are in', () => {
    // `source-checkout.test.ts` holds these names against Content's own.
    const { paths } = duxtSourcesCacheKey([
      {
        repo: 'kirchDev/duxt',
        path: 'docs',
        refs: [{ tag: 'v0.5.0' }, { branch: 'main' }],
        locales: ['en-GB', 'de']
      },
      { repo: 'https://gitlab.com/acme/handbook.git', path: 'docs' }
    ]);

    expect(paths).toEqual([
      '.data/content/github.com-kirchDev-duxt-main',
      '.data/content/github.com-kirchDev-duxt-tag-v0.5.0',
      '.data/content/gitlab.com-acme-handbook-main'
    ]);
  });

  it('names nothing for a list it was not given, or with one in doubt', () => {
    expect(duxtSourcesCachePaths('www/.data/content').paths).toEqual([]);
    expect(
      duxtSourcesCacheKey([
        { repo: 'acme/docs', path: 'docs' },
        { repo: 'https://gitlab.com/acme/team/docs', path: 'docs' }
      ]).paths
    ).toEqual([]);
  });
});

describe('duxtSourcesCache', () => {
  const sources: DuxtSource[] = [
    { repo: 'acme/docs', path: 'docs', refs: [{ tag: 'v1' }, { tag: 'v2' }] },
    { repo: 'https://gitlab.com/acme/handbook', path: 'docs' }
  ];
  const git = 'application/x-git-upload-pack-advertisement';
  const refs = (type = git, status = 200) =>
    new Response('refs', { status, headers: { 'content-type': type } });
  const asked = (answer: (url: string) => Promise<Response>) => {
    const fetch = vi.fn((url: string, _options?: RequestInit) => answer(url));
    vi.stubGlobal('fetch', fetch);
    return fetch;
  };
  afterEach(() => vi.unstubAllGlobals());

  it('asks each repository once, without a sign-in, and says that it did', async () => {
    const fetch = asked(async () => refs());

    expect(await duxtSourcesCache({}, { sources })).toEqual({
      ...duxtSourcesCacheKey(sources),
      verified: true
    });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://github.com/acme/docs/info/refs?service=git-upload-pack',
      'https://gitlab.com/acme/handbook/info/refs?service=git-upload-pack'
    ]);
    for (const [, options] of fetch.mock.calls) {
      expect(Object.keys(options!)).toEqual(['signal']);
    }
  });

  it.each([
    ['asks for a sign-in', async () => refs(git, 401)],
    ['answers with a page', async () => refs('text/html')],
    ['does not answer', () => Promise.reject(new TypeError('fetch failed'))]
  ])('keeps nothing when one repository %s', async (_, answer) => {
    asked(async (url) => (url.includes('gitlab') ? answer() : refs()));
    const result = await duxtSourcesCache({}, { sources });

    expect(result).toMatchObject({ cacheable: false, key: '', paths: [] });
    expect(result.verified).toBeUndefined();
    expect(result.reason).toBe(
      'remote source https://gitlab.com/acme/handbook could not be read without signing in'
    );
  });

  describe('in doubt about a folder of public sources', () => {
    let root: string;
    beforeEach(() => {
      root = mkdtempSync(join(tmpdir(), 'duxt-sources-cache-'));
      asked(async () => refs());
    });
    afterEach(() => rmSync(root, { recursive: true }));
    const nothing = {
      cacheable: false,
      verified: true,
      key: '',
      paths: []
    };

    // Content names these in ways of its own, or like another repository's.
    it.each([
      'https://gitlab.com/acme/team/docs',
      'https://git.example.com/acme/docs',
      'https://example.com:8443/acme/docs',
      'https://example.com/acme/docs?ref=main',
      'http://example.com/acme/docs'
    ])('keeps nothing for an address like %s', async (repo) => {
      const list = [...sources, { repo, path: 'docs', slug: 'doubt' }];
      const result = await duxtSourcesCache({}, { sources: list });

      expect(result).toMatchObject(nothing);
      expect(result.reason).toContain(`${repo} is not written as`);
    });

    it.each([
      'content.config.ts',
      'content.config/index.mjs',
      '.config/content.ts',
      '.config/content.config.json',
      '.contentrc'
    ])('keeps nothing for a site with its own %s', async (name) => {
      const layer = join(root, 'layer');
      const file = join(layer, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, '');

      for (const options of [
        { rootDir: layer },
        { rootDir: root, directories: [root, join(root, 'app'), layer] }
      ]) {
        const result = await duxtSourcesCache(options, { sources });
        expect(result).toMatchObject(nothing);
        expect(result.reason).toMatch(
          /content.* declares collections of its own/
        );
      }
    });

    it("does not take Duxt's own collections for the site's", async () => {
      const installed = join(root, 'installed');
      symlinkSync(fileURLToPath(new URL('..', import.meta.url)), installed);

      expect(
        await duxtSourcesCache(
          { rootDir: root, directories: [root, installed] },
          { sources }
        )
      ).toMatchObject({ cacheable: true, verified: true });
    });
  });

  it('asks nobody about a list that is declined already', async () => {
    const fetch = asked(async () => refs());
    const [, handbook] = sources;
    const list = [handbook!, { repo: 'git@github.com:o/r.git', path: 'docs' }];

    expect((await duxtSourcesCache({}, { sources: list })).cacheable).toBe(
      false
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('runDuxtSourcesCacheCli', () => {
  const listed = duxtSourcesCacheKey([
    { repo: 'o/r', path: 'docs', refs: [{ branch: 'main' }, { tag: 'v1' }] }
  ]);
  const cacheable = {
    ...listed,
    verified: true,
    ...duxtSourcesCachePaths('www/.data/content', listed.entries)
  };

  it('writes the step outputs a workflow reads', () => {
    const { output, exitCode } = runDuxtSourcesCacheCli(
      ['--github'],
      cacheable
    );

    expect(exitCode).toBe(0);
    expect(output).toContain('cacheable=true');
    expect(output).toContain('verified=true');
    expect(output).toContain('path=www/.data/content');
    expect(output).toContain(`key=${cacheable.key}`);
  });

  it('writes the multi-line paths as a heredoc $GITHUB_OUTPUT accepts', () => {
    const { output } = runDuxtSourcesCacheCli(['--github'], cacheable);

    const lines = output.split('\n');
    const start = lines.findIndex((line) => line.startsWith('paths<<'));
    const delimiter = lines[start]!.slice('paths<<'.length);

    expect(start).toBeGreaterThanOrEqual(0);
    expect(cacheable.paths).toHaveLength(2);
    expect(lines.slice(start + 1, lines.indexOf(delimiter, start + 1))).toEqual(
      cacheable.paths
    );
    // A delimiter that also occurs in the value ends the block early and turns
    // the rest of it into forged step outputs.
    expect(cacheable.paths).not.toContain(delimiter);
  });

  it('says why there is nothing to cache, and still succeeds', () => {
    // A repository with no remote sources is not a broken one, so a job that
    // asks for the key gets an answer rather than a failed step.
    const { output, exitCode } = runDuxtSourcesCacheCli(['--github'], {
      ...duxtSourcesCacheKey([{ path: 'docs' }]),
      ...duxtSourcesCachePaths('.data/content')
    });

    expect(exitCode).toBe(0);
    expect(output).toContain('cacheable=false');
    expect(output).toContain('verified=false');
    expect(output).toContain('key=');
    expect(output).toMatch(/reason=.*remote source/i);
  });

  it('never prints a credential to a human either', () => {
    // The redaction rule is absolute, and the human-readable listing is the
    // one output that printed a source's URL verbatim — a local terminal, a
    // pasted log, a screenshot in an issue.
    const { output } = runDuxtSourcesCacheCli([], {
      ...duxtSourcesCacheKey([
        {
          repo: 'https://reader:s3cret-token@github.com/o/private',
          path: 'docs',
          refs: [{ branch: 'main' }]
        }
      ]),
      ...duxtSourcesCachePaths('www/.data/content')
    });

    expect(output).toContain('github.com/o/private');
    expect(output).not.toContain('s3cret-token');
    expect(output).not.toContain('reader:');
  });

  it('prints the entries it keyed over for a human', () => {
    const { output } = runDuxtSourcesCacheCli([], cacheable);

    expect(output).toContain('https://github.com/o/r');
    expect(output).toContain('branch:main');
    expect(output).toContain(cacheable.key);
    for (const path of cacheable.paths) {
      expect(output).toContain(`path   ${path}\n`);
    }
  });
});
