import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDuxtSince } from '../app/composables/useDuxtSince';
import { lineStart, showSince, sinceVersion } from '../app/utils/since';
import { sourceForPath } from '../app/utils/version-paths';
import { duxtManifest } from '../build/sections/sections-resolve';

vi.mock('../build/config/duxt-contributions', async (importOriginal) =>
  (await import('./fixtures/stand-in-sections')).withStandInSections(
    await importOriginal()
  )
);

describe('sinceVersion', () => {
  it('reads tags, partial versions and line labels', () => {
    expect(sinceVersion('v12.2.0')).toEqual([12, 2, 0]);
    expect(sinceVersion('duxt@v0.17.1')).toEqual([0, 17, 1]);
    expect(sinceVersion('2.1')).toEqual([2, 1, 0]);
    expect(sinceVersion('0.17.x')).toEqual([0, 17, 0]);
    expect(sinceVersion('v3.0.0-rc.1')).toEqual([3, 0, 0]);
    expect(sinceVersion('main')).toBeUndefined();
    expect(sinceVersion(undefined)).toBeUndefined();
  });
});

describe('lineStart', () => {
  it('groups by major from 1.0 and by minor below it', () => {
    expect(lineStart([12, 4, 1])).toEqual([12, 0, 0]);
    expect(lineStart([0, 17, 3])).toEqual([0, 17, 0]);
  });
});

describe('showSince', () => {
  const reading = sinceVersion('v12.4.1');

  it('shows what arrived within the line being read', () => {
    expect(showSince('v12.2.0', reading)).toBe(true);
  });

  it('hides what an older line already had', () => {
    expect(showSince('v11.21.1', reading)).toBe(false);
  });

  it('hides the line start itself', () => {
    expect(showSince('v12.0.0', reading)).toBe(false);
    expect(showSince('v0.17.0', sinceVersion('v0.17.2'))).toBe(false);
  });

  it('shows a version not released yet', () => {
    expect(showSince('v13.0.0', reading)).toBe(true);
  });

  it('keeps every badge where hiding is off or nothing is being read', () => {
    expect(showSince('v11.21.1', reading, false)).toBe(true);
    expect(showSince('v11.21.1', undefined)).toBe(true);
    expect(showSince('soon', reading)).toBe(true);
  });
});

describe('useDuxtSince', () => {
  type Source = Pick<
    DuxtResolvedSource,
    'status' | 'repo' | 'edition' | 'ref' | 'refKind' | 'version'
  > & { generated?: { declaration: number } };

  const upcoming = {
    status: 'upcoming',
    refKind: 'branch',
    ref: 'main'
  } as const;
  const latest = { status: 'current', refKind: 'tag', ref: 'v0.42.1' } as const;

  function badges(current: Source, sources: Source[], hideOlder = true) {
    vi.stubGlobal('computed', <T>(read: () => T) => ({
      get value() {
        return read();
      }
    }));
    vi.stubGlobal('useDuxtConfig', () => ({ since: { hideOlder } }));
    vi.stubGlobal('useDuxtVersion', () => ({
      current: { value: current },
      sources: { value: [current, ...sources] }
    }));
    return useDuxtSince();
  }

  afterEach(() => vi.unstubAllGlobals());

  it('only shows badges newer than the latest release on an upcoming branch', () => {
    const shows = badges(upcoming, [latest]);

    expect(shows('v0.28.0')).toBe(false);
    expect(shows('v0.42.1')).toBe(false);
    expect(shows('v0.42.2')).toBe(true);
  });

  it('uses the latest named local release when reading an upcoming numeric preview', () => {
    const shows = badges({ status: 'upcoming', version: 'v0.44.0' }, [
      { ...latest, ref: 'duxt@v0.40.9', version: 'v0.40.x' },
      { status: 'current', version: 'v0.42.1', ref: 'v0.42.1' },
      { status: 'maintained', version: 'v0.41.9', ref: 'v0.41.9' }
    ]);

    expect(shows('v0.28.0')).toBe(false);
    expect(shows('v0.42.1')).toBe(false);
    expect(shows('v0.42.2')).toBe(true);
  });

  it.each([
    ['v0.42.1', 'v0.42.x', [false, false, true]],
    ['v0.42.1', '!', [false, false, true]],
    ['v0.42.1-rc.1', 'v0.42.1', [true, true, true]]
  ] as const)(
    'uses the declared local version %s with display label %s',
    (version, label, expected) => {
      const sources = duxtManifest([
        { path: 'docs/stable', version, label, default: true },
        { path: 'docs/main', version: 'main', status: 'upcoming' }
      ]);
      const current = sources.find((source) => source.status === 'upcoming')!;
      const shows = badges(current, sources);

      expect(['v0.28.0', 'v0.42.1', 'v0.42.2'].map(shows)).toEqual(expected);
    }
  );

  it.each([
    ['no parent ref', undefined],
    ['an unrelated parent tag', 'v0.50.0']
  ])('uses the OpenAPI file release with %s', (_, ref) => {
    const sources = duxtManifest([
      {
        path: 'docs',
        origin: { repo: 'acme/sdk', ref },
        generated: [
          {
            type: 'openapi',
            label: 'API',
            path: 'openapi/stable.yaml',
            versions: [
              { version: 'v0.42.1' },
              { version: 'main', path: 'openapi/main.yaml', status: 'upcoming' }
            ]
          }
        ]
      }
    ]);
    const current = sourceForPath('/main/api', sources)!;
    const shows = badges(current, sources);

    expect(['v0.28.0', 'v0.42.1', 'v0.42.2'].map(shows)).toEqual([
      false,
      false,
      true
    ]);
  });

  it.each<[string, Source]>([
    ['another repository', { ...latest, ref: 'v0.43.0', repo: 'other' }],
    ['another edition', { ...latest, ref: 'v0.43.0', edition: 'other' }],
    [
      'another artefact',
      { ...latest, ref: 'v0.43.0', generated: { declaration: 1 } }
    ],
    ['a prerelease tag', { ...latest, ref: 'v0.43.0-rc.1' }],
    [
      'a prerelease local version',
      { status: 'current', version: 'v0.43.0-rc.1', ref: 'v0.43.0-rc.1' }
    ],
    ['an upcoming tag', { ...latest, status: 'upcoming', ref: 'v0.43.0' }],
    [
      'a moving branch',
      { status: 'current', refKind: 'branch', ref: 'next', version: 'v0.43.0' }
    ],
    [
      'a line label',
      { status: 'maintained', version: 'v0.43.x', ref: 'v0.43.x' }
    ]
  ])('ignores %s when finding the latest release', (_, other) => {
    const shows = badges(upcoming, [other, { ...latest, ref: 'duxt@v0.42.1' }]);

    expect(shows('v0.42.1')).toBe(false);
    expect(shows('v0.42.2')).toBe(true);
  });

  it('shows supplied badges without a comparable release or a readable badge version', () => {
    expect(badges({ ...upcoming, version: 'v0.44.0' }, [])('v0.28.0')).toBe(
      true
    );
    expect(badges(upcoming, [latest])('soon')).toBe(true);
  });

  it('honors hideOlder: false on upcoming sources', () => {
    expect(badges(upcoming, [latest], false)('v0.28.0')).toBe(true);
  });

  it('keeps within-line badges on released sources', () => {
    expect(badges(latest, [])('v0.42.1')).toBe(true);
  });
});
