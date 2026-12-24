import type { ContentNavigationItem } from '@nuxt/content';
import { computed, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDuxtSidebar } from '../app/composables/useDuxtSidebar';
import { menuLinks } from '../app/utils/navigation-menu';
import {
  nameOverviews,
  navigationPagePaths,
  sectionItems,
  sidebarGroups
} from '../app/utils/navigation-tree';
import { currentSection } from '../app/utils/section-scope';
import { versionChoices } from '../app/utils/version-choices';
import { sourceForPath } from '../app/utils/version-paths';

const docs = { label: 'Docs', to: '/docs' };

const source = (version?: string, prefix = '') => ({
  prefix,
  repo: 'demo',
  version,
  isDefault: !prefix
});
const versioned = [source('v3.x'), source('v2.x', '/docs/v2.x')];

/** A page of Docs that a header menu also links, so its own branch is itself. */
function controlsAt(
  path: string,
  tree: ContentNavigationItem[],
  {
    linked = path,
    sections = [docs],
    mode = 'groups',
    sources = versioned
  }: {
    linked?: string;
    sections?: { label: string; to: string }[];
    mode?: 'groups' | 'picker';
    sources?: ReturnType<typeof source>[];
  } = {}
) {
  const navigation = ref(tree);
  vi.stubGlobal('useDuxtConfig', () => ({
    sidebar: { sections: mode },
    resolvedSources: sources
  }));
  vi.stubGlobal('useDuxtPath', () => ref(path));
  vi.stubGlobal('useDuxtSection', () => ({
    items: computed(() => sectionItems(tree, linked, path))
  }));
  vi.stubGlobal('useDuxtSectionRow', () => ({
    sections: ref(sections),
    lookup: ref(path)
  }));
  return useDuxtSidebar(navigation).controls.value;
}

const page = (path: string): ContentNavigationItem => ({ title: path, path });
const folder = (path: string, children: ContentNavigationItem[]) => ({
  ...page(path),
  children
});

beforeEach(() => {
  vi.stubGlobal('computed', computed);
  vi.stubGlobal('useI18n', () => ({ t: (key: string) => key }));
  vi.stubGlobal('useDuxtEdition', () => ({ options: ref([]) }));
  vi.stubGlobal('sourceForPath', sourceForPath);
  vi.stubGlobal('versionChoices', versionChoices);
  vi.stubGlobal('asText', (value: unknown) => value);
  vi.stubGlobal('sidebarShowsVersion', () => false);
  vi.stubGlobal('menuLinks', menuLinks);
  vi.stubGlobal('currentSection', currentSection);
  vi.stubGlobal('nameOverviews', nameOverviews);
  vi.stubGlobal('navigationPagePaths', navigationPagePaths);
  vi.stubGlobal('sidebarGroups', sidebarGroups);
});
afterEach(() => vi.unstubAllGlobals());

describe('the search and version controls of the sidebar head', () => {
  const tree = [folder('/docs', [page('/docs'), page('/docs/images')])];

  it('stay on a page with a menu link of its own in the only group', () => {
    expect(controlsAt('/docs/images', tree)).toBe(true);
    expect(controlsAt('/docs', tree, { linked: '/docs' })).toBe(true);
  });

  it.each([
    ['without a version', [source()]],
    ['with a single version', [source('v3.x')]]
  ])('follow the branch of the page on a site %s', (_, sources) => {
    expect(controlsAt('/docs/images', tree, { sources })).toBe(false);
    expect(controlsAt('/docs', tree, { sources })).toBe(true);
  });

  it('count the pages below a folder, not the entries of the group', () => {
    const nested = (children: ContentNavigationItem[]) => [
      folder('/docs', [folder('/docs/guide', children)])
    ];
    expect(
      controlsAt(
        '/docs/guide/a',
        nested([page('/docs/guide/a'), page('/docs/guide/b')])
      )
    ).toBe(true);
    expect(controlsAt('/docs/guide/a', nested([page('/docs/guide/a')]))).toBe(
      false
    );
  });

  it('go to the header where the only group is a single page', () => {
    expect(controlsAt('/docs', [page('/docs')])).toBe(false);
  });

  it('go to the header on a single page under a picker or outside a group', () => {
    const other = { label: 'Other', to: '/other' };
    expect(
      controlsAt('/docs/images', tree, {
        mode: 'picker',
        sections: [docs, other]
      })
    ).toBe(false);
    expect(controlsAt('/docs/images', tree, { sections: [other] })).toBe(false);
  });
});
