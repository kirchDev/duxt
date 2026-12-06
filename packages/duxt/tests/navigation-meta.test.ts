import { describe, expect, it } from 'vitest';
import {
  isNavigationMeta,
  NAVIGATION_META_LIKE,
  navigationMetaFolder
} from '../build/content/navigation-meta';
import { PAGES_INCLUDE } from '../build/sources/sources';
import { duxtPageSearchable } from '../app/utils/page-controls';
import { applyFolderMeta } from '../app/utils/navigation-tree';

describe("a folder's .navigation.yml (#223)", () => {
  it('is read by every docs collection', () => {
    expect(PAGES_INCLUDE).toBe('**/{*.md,.navigation.yml}');
  });

  it.each([
    ['/guides/.navigation', true],
    ['/.navigation', true],
    ['/de-DE/reference/components/.navigation', true],
    ['/guides/navigation', false],
    ['/reference/components/navigation', false],
    ['/guides', false],
    [undefined, false]
  ])('%s is a navigation row: %s', (path, expected) => {
    expect(isNavigationMeta(path)).toBe(expected);
  });

  it('describes the folder it sits in', () => {
    expect(navigationMetaFolder('/guides/.navigation')).toBe('/guides');
    expect(navigationMetaFolder('/.navigation')).toBe('/');
    expect(NAVIGATION_META_LIKE).toBe('%/.navigation');
  });

  it('is never offered to search, llms.txt or MCP', () => {
    expect(duxtPageSearchable({ path: '/guides/.navigation' })).toBe(false);
    expect(duxtPageSearchable({ path: '/guides/install' })).toBe(true);
    expect(duxtPageSearchable({ path: '/guides/install', search: false })).toBe(
      false
    );
  });

  it('titles a folder over its index page, and only a folder', () => {
    const tree = [
      {
        title: 'Guides (from index)',
        path: '/guides',
        children: [{ title: 'Install', path: '/guides/install' }]
      },
      { title: 'Lone page', path: '/lone' }
    ];

    expect(
      applyFolderMeta(
        tree,
        new Map([
          ['/guides', { title: 'Anleitungen', icon: 'lucide:book' }],
          ['/lone', { title: 'Not a folder' }]
        ])
      )
    ).toEqual([
      {
        title: 'Anleitungen',
        icon: 'lucide:book',
        path: '/guides',
        children: [{ title: 'Install', path: '/guides/install' }]
      },
      { title: 'Lone page', path: '/lone' }
    ]);
  });

  it('leaves a folder without a file as it was', () => {
    const tree = [
      {
        title: 'Guides',
        path: '/guides',
        children: [{ title: 'Install', path: '/guides/install' }]
      }
    ];
    expect(applyFolderMeta(tree, new Map())).toBe(tree);
    expect(
      applyFolderMeta(tree, new Map([['/other', { title: 'X' }]]))
    ).toEqual(tree);
  });
});
