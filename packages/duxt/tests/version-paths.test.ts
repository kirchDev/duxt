import { describe, expect, it } from 'vitest';
import {
  isInside,
  missingTargets,
  sourceForPath,
  versionPath,
  versionSwitchedFrom,
  versionSwitchLink,
  versionSwitchPath
} from '../app/utils/version-paths';
import { resolveSources } from '../build/sources/sources-resolve';

/** The development site's own list: two repositories, a branch and a tag. */
const sources = resolveSources(
  [
    { path: 'docs', slug: 'duxt' },
    {
      repo: 'kirchDev/workflows',
      path: 'docs',
      refs: ['main', { tag: 'v0.7.0' }]
    }
  ],
  { defaultRef: 'main' }
);

describe('isInside', () => {
  it('matches the prefix itself and anything under it', () => {
    expect(isInside('/workflows', '/workflows')).toBe(true);
    expect(isInside('/workflows/guides', '/workflows')).toBe(true);
  });

  it('does not match a sibling that merely starts the same', () => {
    // The reason this is not a bare startsWith: /workflows-old is its own path.
    expect(isInside('/workflows-old', '/workflows')).toBe(false);
    expect(isInside('/workflows-old/guides', '/workflows')).toBe(false);
  });

  it('treats an empty prefix as matching everything', () => {
    expect(isInside('/anything', '')).toBe(true);
  });
});

describe('sourceForPath', () => {
  it('picks the version, not the repository, inside a versioned path', () => {
    // Both prefixes match; taking the first said "main" while reading the tag.
    expect(sourceForPath('/workflows/v0.7.0', sources)?.collection).toBe(
      'docs_workflows_v0_7_0'
    );
    expect(sourceForPath('/workflows/v0.7.0/guides', sources)?.collection).toBe(
      'docs_workflows_v0_7_0'
    );
  });

  it('picks the branch outside the version', () => {
    expect(sourceForPath('/workflows', sources)?.collection).toBe(
      'docs_workflows'
    );
    expect(sourceForPath('/workflows/guides', sources)?.collection).toBe(
      'docs_workflows'
    );
  });

  it('picks the other repository', () => {
    expect(sourceForPath('/duxt/getting-started', sources)?.collection).toBe(
      'docs_duxt'
    );
  });

  it('falls back to an unprefixed source when nothing matches', () => {
    const single = resolveSources([{ path: 'docs' }]);

    expect(sourceForPath('/anything', single)?.collection).toBe('docs');
  });

  it('returns nothing when no source can serve the path', () => {
    expect(sourceForPath('/elsewhere', sources)).toBeUndefined();
  });
});

describe('versionPath', () => {
  it('keeps the page when switching version', () => {
    expect(
      versionPath('/workflows/guides', '/workflows', '/workflows/v0.7.0')
    ).toBe('/workflows/v0.7.0/guides');
  });

  it('switches back without leaving the version segment behind', () => {
    // The bug: /workflows/v0.7.0 became /workflows/v0.7.0/v0.7.0, and again on
    // the next click, because the current prefix was mismatched.
    expect(
      versionPath('/workflows/v0.7.0/guides', '/workflows/v0.7.0', '/workflows')
    ).toBe('/workflows/guides');
  });

  it('does not double a prefix when the page is the version root', () => {
    expect(
      versionPath('/workflows/v0.7.0', '/workflows/v0.7.0', '/workflows')
    ).toBe('/workflows');
    expect(versionPath('/workflows', '/workflows', '/workflows/v0.7.0')).toBe(
      '/workflows/v0.7.0'
    );
  });

  it('handles a default version served without a prefix', () => {
    expect(versionPath('/guides', '/', '/v1.x')).toBe('/v1.x/guides');
    expect(versionPath('/v1.x/guides', '/v1.x', '/')).toBe('/guides');
  });

  it('never returns an empty path', () => {
    expect(versionPath('/v1.x', '/v1.x', '/')).toBe('/');
  });

  it('takes a global changelog to the selected version overview', () => {
    expect(versionPath('/demo/changelog', '/demo', '/demo/v2.x', true)).toBe(
      '/demo/v2.x'
    );
  });

  it('keeps a release page when the target version has that release', () => {
    expect(
      versionSwitchPath(
        '/releases/v0.2.0',
        '/releases',
        '/v0.3.0/releases',
        new Set()
      )
    ).toBe('/v0.3.0/releases/v0.2.0');
  });

  it('lands at the changelog overview when the target lacks the release', () => {
    // The switcher must not carry a release slug into a version that never
    // shipped it: that would be a 404, where the version's own release history
    // is the page the reader was looking for.
    expect(
      versionSwitchPath(
        '/releases/v0.3.0',
        '/releases',
        '/v0.2.0/releases',
        new Set(['/v0.2.0/releases/v0.3.0'])
      )
    ).toBe('/v0.2.0/releases');
  });

  it('round-trips through every version of a source', () => {
    const versions = sources
      .filter((source) => source.version)
      .map((source) => source.prefix || '/');
    const start = '/workflows/guides';

    for (const target of versions) {
      const moved = versionPath(start, '/workflows', target);
      const back = versionPath(moved, target, '/workflows');

      expect(back).toBe(start);
    }
  });
});

describe('versionSwitchLink', () => {
  it('is the plain path where the target has the page', () => {
    expect(versionSwitchLink('/v1.x/guides', '/v1.x', '/v2.x', new Set())).toBe(
      '/v2.x/guides'
    );
  });

  it('names the page the reader left where the target lacks it', () => {
    expect(
      versionSwitchLink(
        '/v1.x/guides',
        '/v1.x',
        '/v2.x',
        new Set(['/v2.x/guides'])
      )
    ).toBe('/v2.x#version-from=%2Fv1.x%2Fguides');
  });

  it('lands at the root of a default version served without a prefix', () => {
    expect(
      versionSwitchLink(
        '/v0.15.0/about/branding',
        '/v0.15.0',
        '/',
        new Set(['/about/branding'])
      )
    ).toBe('/#version-from=%2Fv0.15.0%2Fabout%2Fbranding');
  });

  it('ignores a page missing from another version than the target', () => {
    expect(
      versionSwitchLink('/guides', '/', '/v2.x', new Set(['/v1.x/guides']))
    ).toBe('/v2.x/guides');
  });
});

describe('versionSwitchedFrom', () => {
  it('reads the path back out of the hash the router has decoded', () => {
    const link = versionSwitchLink('/a b/100%', '/', '/v2', {
      has: () => true
    } as unknown as ReadonlySet<string>);

    expect(
      versionSwitchedFrom(decodeURIComponent(new URL(link, 'https://a').hash))
    ).toBe('/a b/100%');
  });

  it('reads nothing out of another hash', () => {
    for (const hash of [
      '',
      '#install',
      '#edition-from=/go/x',
      '#version-from='
    ])
      expect(versionSwitchedFrom(hash), hash).toBeUndefined();
  });

  it('takes a path only, never text or another site', () => {
    for (const from of ['Free text', 'https://example.com/x', '//example.com'])
      expect(
        versionSwitchedFrom(`#version-from=${from}`),
        from
      ).toBeUndefined();
  });
});

describe('missingTargets', () => {
  it('names the targets nothing serves, in the order asked', async () => {
    const served = new Set(['/v2/guide']);

    expect(
      await missingTargets(
        ['/v1/guide', '/v2/guide', '/v3/guide'],
        (target) => Promise.resolve(served.has(target)),
        true
      )
    ).toEqual(['/v1/guide', '/v3/guide']);
  });

  it('starts every server lookup before the first answer arrives', async () => {
    const answers: ((served: boolean) => void)[] = [];
    const pending = missingTargets(
      ['/v1/a', '/v2/a', '/v3/a'],
      () => new Promise<boolean>((resolve) => answers.push(resolve)),
      true
    );

    expect(answers).toHaveLength(3);

    answers.forEach((answer) => answer(true));
    expect(await pending).toEqual([]);
  });

  it('waits for one browser lookup to finish before starting the next', async () => {
    const first = Promise.withResolvers<boolean>();
    const started: string[] = [];
    const pending = missingTargets(
      ['/v1/a', '/v2/a', '/v3/a'],
      (target) => {
        started.push(target);
        return target === '/v1/a' ? first.promise : false;
      },
      false
    );

    expect(started).toEqual(['/v1/a']);
    first.resolve(true);
    expect(await pending).toEqual(['/v2/a', '/v3/a']);
  });

  it('takes an answer that needs no lookup', async () => {
    expect(await missingTargets(['/elsewhere'], () => false, true)).toEqual([
      '/elsewhere'
    ]);
  });
});
