import type { ContentNavigationItem } from '@nuxt/content';
import { computed, createApp, inject, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDuxtScope } from '../app/composables/useDuxtScope';
import { useDuxtSection } from '../app/composables/useDuxtSection';
import { useDuxtSectionRow } from '../app/composables/useDuxtSectionRow';
import { useDuxtSidebar } from '../app/composables/useDuxtSidebar';
import * as decisionLog from '../app/utils/decision-log';
import * as navigationMenu from '../app/utils/navigation-menu';
import * as navigationTree from '../app/utils/navigation-tree';
import * as sectionScope from '../app/utils/section-scope';
import * as sidebarHead from '../app/utils/sidebar-head';
import { versionChoices } from '../app/utils/version-choices';
import { isInside, sourceForPath } from '../app/utils/version-paths';

const page = (path: string): ContentNavigationItem => ({ title: path, path });
const folder = (
  path: string,
  ...children: ContentNavigationItem[]
): ContentNavigationItem => ({ ...page(path), page: false, children });

const wiki = [folder('/wiki', page('/wiki'), page('/wiki/harbour'))];

/** The scope label at a path; `head` is what the layout provides, if at all. */
function labelAt(
  path: string,
  tree: ContentNavigationItem[],
  {
    head,
    sections = []
  }: { head?: boolean; sections?: { label: string; to: string }[] } = {}
) {
  const navigation = ref(tree);
  vi.stubGlobal('useDuxtConfig', () => ({
    sections,
    resolvedSources: [{ prefix: '/wiki', repo: 'wiki' }]
  }));
  vi.stubGlobal('useDuxtPath', () => ref(path));
  vi.stubGlobal('useDuxtNavigation', () => ({ data: navigation }));

  const app = createApp({});
  if (head !== undefined)
    app.provide(sidebarHead.duxtSidebarHeadKey, ref(head));
  return app.runWithContext(() => useDuxtScope(navigation).label.value);
}

beforeEach(() => {
  for (const [name, value] of Object.entries({
    ...decisionLog,
    ...navigationMenu,
    ...navigationTree,
    ...sectionScope,
    ...sidebarHead,
    computed,
    inject,
    isInside,
    sourceForPath,
    versionChoices,
    useDuxtSection,
    useDuxtSectionRow,
    useDuxtSidebar,
    useDuxtEdition: () => ({ options: ref([]) }),
    useDuxtVersion: () => ({ choices: ref([]), switchable: ref(false) }),
    useI18n: () => ({ t: (key: string) => key }),
    asText: (value: unknown) => value
  }))
    vi.stubGlobal(name, value);
});
afterEach(() => vi.unstubAllGlobals());

describe('the scope label the phone menu opens its page list on', () => {
  it('is empty outside the tree in a layout without a sidebar', () => {
    expect(labelAt('/showcase', wiki)).toBe('');
  });

  it('is empty there although the tree has an entry at the root', () => {
    expect(labelAt('/showcase', [page('/'), ...wiki])).toBe('');
  });

  it('is empty on the landing page, whatever its layout', () => {
    expect(labelAt('/', [page('/'), ...wiki], { head: true })).toBe('');
  });

  it('names the documentation on a page in the tree', () => {
    expect(labelAt('/wiki/harbour', wiki)).toBe('duxt.nav.docs');
  });

  it.each([
    ['of its own', undefined],
    ['placed in another section', { section: '/guides' }]
  ])('names the documentation on a record of a decision log %s', (_, place) => {
    const tree = decisionLog.foldDecisionLogs(
      [
        folder('/guides', page('/guides/one')),
        folder('/adr', page('/adr'), page('/adr/0001-a'))
      ],
      { folder: 'adr', ...place }
    );
    expect(labelAt('/adr/0001-a', tree)).toBe('duxt.nav.docs');
  });

  it.each([true, false])(
    'names the documentation outside the tree where the layout has a sidebar, its head at %s',
    (head) => {
      expect(labelAt('/docs/hidden', wiki, { head })).toBe('duxt.nav.docs');
    }
  );

  it('names the section where the sidebar is one of groups', () => {
    const sections = [{ label: 'Showcase', to: '/showcase' }];
    expect(labelAt('/showcase', wiki, { sections })).toBe('Showcase');
  });
});
