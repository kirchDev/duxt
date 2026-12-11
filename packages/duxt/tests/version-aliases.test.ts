import { describe, expect, it } from 'vitest';
import { resolveSources } from '../build/sources/sources-resolve';
import { versionAliases } from '../build/sources/version-aliases';
import {
  versionAliasLocation,
  versionAliasRedirect
} from '../build/sources/version-alias-redirect';
import type { DuxtSource } from '../build/sources/sources-resolve';

// What release discovery hands on for `select: 'line'` over a monorepo's
// component tags: two lines, each published at its newest patch.
const lines: DuxtSource = {
  repo: 'acme/docs',
  releases: { select: 'line' },
  refs: [
    { tag: 'duxt@v0.18.2', label: '0.18.x' },
    { tag: 'duxt@v0.17.1', label: '0.17.x' }
  ],
  releaseAliases: {
    'duxt@v0.18.2': ['duxt@v0.18.2', 'duxt@v0.18.1', 'duxt@v0.18.0'],
    'duxt@v0.17.1': ['duxt@v0.17.1', 'duxt@v0.17.0']
  }
};

describe('versionAliases', () => {
  it("sends every release's own prefix to its line's", () => {
    const aliases = versionAliases([lines], resolveSources([lines]));

    expect(aliases).toEqual(
      expect.arrayContaining([
        { from: '/v0.18.2', to: '' },
        { from: '/v0.18.1', to: '' },
        { from: '/v0.18.0', to: '' },
        { from: '/v0.17.1', to: '/0.17.x' },
        { from: '/v0.17.0', to: '/0.17.x' }
      ])
    );
    expect(aliases).toHaveLength(5);
  });

  it('keeps a prefix something still serves', () => {
    // A ref that publishes one release on its own beside its line.
    const kept: DuxtSource = {
      ...lines,
      refs: [...lines.refs!, { tag: 'duxt@v0.17.0' }]
    };
    const aliases = versionAliases([kept], resolveSources([kept]));

    expect(aliases.map((alias) => alias.from)).not.toContain('/v0.17.0');
    expect(aliases.map((alias) => alias.from)).toContain('/v0.17.1');
  });

  it('has nothing to redirect without a line', () => {
    const plain: DuxtSource = {
      repo: 'acme/docs',
      refs: [{ tag: 'v1.0.0' }, { tag: 'v0.9.0' }]
    };

    expect(versionAliases([plain], resolveSources([plain]))).toEqual([]);
  });
});

describe('versionAliasRedirect', () => {
  const aliases = [
    { from: '/v0.18.1', to: '' },
    { from: '/v0.17.0', to: '/0.17.x' }
  ];
  const locales = ['de-DE', 'fr-FR'];

  it('keeps the page and the reader’s locale', () => {
    expect(
      versionAliasRedirect('/v0.17.0/writing/pages', aliases, locales)
    ).toBe('/0.17.x/writing/pages');
    expect(versionAliasRedirect('/de-DE/v0.17.0', aliases, locales)).toBe(
      '/de-DE/0.17.x'
    );
    expect(
      versionAliasRedirect('/de-DE/v0.18.1/sources', aliases, locales)
    ).toBe('/de-DE/sources');
    expect(versionAliasRedirect('/v0.18.1', aliases, locales)).toBe('/');
  });

  it('leaves every other path alone', () => {
    expect(versionAliasRedirect('/v0.17.01', aliases, locales)).toBeUndefined();
    expect(
      versionAliasRedirect('/0.17.x/v0.17.0', aliases, locales)
    ).toBeUndefined();
    expect(versionAliasRedirect('/writing', aliases, locales)).toBeUndefined();
  });

  it('carries the query along', () => {
    expect(versionAliasLocation('/v0.17.0/a?q=1?x', aliases, locales)).toBe(
      '/0.17.x/a?q=1?x'
    );
    expect(versionAliasLocation('/v0.17.0?', aliases, locales)).toBe('/0.17.x');
  });
});
