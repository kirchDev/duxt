import type { ContentNavigationItem } from '@nuxt/content';
import { describe, expect, it } from 'vitest';
import {
  flattenedNavigationPages,
  findByPath,
  navigationCardItems,
  navigationPagePaths,
  overlayTranslations,
  translationsByPath,
  sectionItems,
  sidebarGroups,
  trailBelowPrefix,
  nameOverviews,
  withoutOriginalWords
} from '../app/utils/navigation-tree';

describe('flattenedNavigationPages', () => {
  it('uses the index page as the only navigation stop for a nested folder', () => {
    const index = { title: 'Start here', path: '/docs/getting-started' };
    const installation = {
      title: 'Installation',
      path: '/docs/getting-started/installation'
    };
    const overview = { title: 'Docs overview', path: '/docs' };
    const tree = [
      {
        title: 'Docs',
        path: '/docs',
        children: [
          overview,
          {
            title: 'Getting started',
            path: index.path,
            children: [index, installation]
          }
        ]
      },
      { title: 'Reference', path: '/reference' }
    ];

    const pages = flattenedNavigationPages(
      sectionItems(tree, '/docs', index.path)
    );

    expect(pages).toEqual([overview, index, installation]);
  });

  it('keeps the first page at a shared path and still visits duplicate entries’ children', () => {
    const folder = { title: 'Folder', path: '/folder' };
    const first = { title: 'First page', path: '/first' };
    const child = { title: 'Nested page', path: '/folder/child' };

    expect(
      flattenedNavigationPages([
        { title: 'Group', path: folder.path, page: false },
        first,
        folder,
        { title: 'Duplicate', path: folder.path, children: [child] }
      ])
    ).toEqual([first, folder, child]);
  });

  it('keeps tfplugindocs subcategory members but excludes their synthetic group path', () => {
    expect(
      flattenedNavigationPages([
        {
          title: 'Resources',
          path: '/tf/resources',
          page: false,
          children: [
            {
              title: 'People',
              path: '/tf/resources/__duxt-subcategory-0',
              page: false,
              children: [
                { title: 'Account', path: '/tf/resources/account' },
                { title: 'User', path: '/tf/resources/user' }
              ]
            }
          ]
        }
      ] as ContentNavigationItem[]).map((item) => item.path)
    ).toEqual(['/tf/resources/account', '/tf/resources/user']);
  });
});

describe('navigationPagePaths', () => {
  it('keeps versioned pages that a file-extension-based crawler skips', () => {
    expect(
      navigationPagePaths([
        {
          title: 'Releases',
          path: '/releases',
          children: [
            { title: 'Releases', path: '/releases' },
            { title: '0.1.0', path: '/releases/v0.1.0' },
            { title: '0.1.0', path: '/releases/v0.1.0' }
          ]
        },
        {
          title: 'Folder without an index',
          path: '/folder',
          children: [{ title: 'Page', path: '/folder/page' }]
        }
      ])
    ).toEqual(['/releases', '/releases/v0.1.0', '/folder/page']);
  });
});

/** What Content builds for a one-segment prefix: `/workflows`. */
const branchTree: ContentNavigationItem[] = [
  {
    title: 'workflows documentation',
    path: '/workflows',
    children: [
      { title: 'workflows documentation', path: '/workflows' },
      {
        title: 'Guides',
        path: '/workflows/guides',
        children: [
          { title: 'Add a body', path: '/workflows/guides/add-a-body' }
        ]
      }
    ]
  }
] as ContentNavigationItem[];

/** And for a two-segment prefix: `/workflows/v0.7.0` gets a wrapper above it. */
const taggedTree: ContentNavigationItem[] = [
  {
    title: 'Workflows',
    path: '/workflows',
    children: [
      {
        title: 'workflows documentation',
        path: '/workflows/v0.7.0',
        children: [
          { title: 'workflows documentation', path: '/workflows/v0.7.0' },
          {
            title: 'Guides',
            path: '/workflows/v0.7.0/guides',
            children: [
              {
                title: 'Add a body',
                path: '/workflows/v0.7.0/guides/add-a-body'
              }
            ]
          }
        ]
      }
    ]
  }
] as ContentNavigationItem[];

describe('findByPath', () => {
  it('finds a node nested any number of levels down', () => {
    expect(findByPath(taggedTree, '/workflows/v0.7.0/guides')?.title).toBe(
      'Guides'
    );
  });

  it('returns nothing for a path the tree does not hold', () => {
    expect(findByPath(branchTree, '/elsewhere')).toBeUndefined();
  });
});

describe('sectionItems', () => {
  it('lists the section entries on an unversioned tree', () => {
    const items = sectionItems(branchTree, '/workflows', '/workflows/guides');

    expect(items.map((item) => item.title)).toEqual([
      'workflows documentation',
      'Guides'
    ]);
  });

  it('unwraps the extra level a version prefix adds', () => {
    // The bug: the sidebar drew one collapsible group whose only child was
    // itself, because the section matched the wrapper node.
    const items = sectionItems(
      taggedTree,
      '/workflows',
      '/workflows/v0.7.0/guides'
    );

    expect(items.map((item) => item.title)).toEqual([
      'workflows documentation',
      'Guides'
    ]);
  });

  it('gives the same entries for the branch and the tag', () => {
    const fromBranch = sectionItems(
      branchTree,
      '/workflows',
      '/workflows/guides'
    );
    const fromTag = sectionItems(
      taggedTree,
      '/workflows',
      '/workflows/v0.7.0/guides'
    );

    expect(fromTag.map((item) => item.title)).toEqual(
      fromBranch.map((item) => item.title)
    );
  });

  it('stops unwrapping where the route leaves the node', () => {
    // A single root the route is NOT inside must stay visible, or the sidebar
    // would show its children as if they were the section.
    const items = sectionItems(taggedTree, undefined, '/somewhere-else');

    expect(items.map((item) => item.title)).toEqual(['Workflows']);
  });

  it('returns the whole tree when the section is unknown', () => {
    const items = sectionItems(
      branchTree,
      '/nothing-here',
      '/workflows/guides'
    );

    expect(items.map((item) => item.title)).toEqual([
      'workflows documentation',
      'Guides'
    ]);
  });
});

/** A tfplugindocs category whose pages carry a `subcategory`. */
const groupedTree: ContentNavigationItem[] = [
  {
    title: 'Resources',
    path: '/tf/resources',
    children: [
      { title: 'Team', path: '/tf/resources/team' },
      {
        title: 'People',
        path: '/tf/resources/__duxt-subcategory-0',
        page: false,
        children: [{ title: 'User', path: '/tf/resources/user' }]
      }
    ]
  }
] as ContentNavigationItem[];

describe('trailBelowPrefix', () => {
  it('drops the wrapper nodes on a versioned page', () => {
    const trail = trailBelowPrefix(
      taggedTree,
      '/workflows/v0.7.0/guides/add-a-body',
      '/workflows/v0.7.0'
    );

    expect(trail.map((item) => item.title)).toEqual(['Guides', 'Add a body']);
  });

  it('gives the same trail as the unversioned page', () => {
    const versioned = trailBelowPrefix(
      taggedTree,
      '/workflows/v0.7.0/guides/add-a-body',
      '/workflows/v0.7.0'
    );
    const plain = trailBelowPrefix(
      branchTree,
      '/workflows/guides/add-a-body',
      '/workflows'
    );

    expect(versioned.map((item) => item.title)).toEqual(
      plain.map((item) => item.title)
    );
  });

  it('returns nothing for a page that is not in the tree', () => {
    expect(trailBelowPrefix(branchTree, '/missing', '/workflows')).toEqual([]);
  });

  it('walks through a non-page group without putting it in the trail', () => {
    const trail = trailBelowPrefix(groupedTree, '/tf/resources/user', '/tf');

    expect(trail.map((item) => item.title)).toEqual(['Resources', 'User']);
    expect(trail.map((item) => item.path)).not.toContain(
      '/tf/resources/__duxt-subcategory-0'
    );
  });
});

describe('navigationCardItems', () => {
  it('lists a non-page group’s members rather than the group itself', () => {
    const items = navigationCardItems(groupedTree[0], '/tf/resources');

    expect(items.map((item) => item.path)).toEqual([
      '/tf/resources/team',
      '/tf/resources/user'
    ]);
  });

  it('draws a folder without an index page as one card to its first page (#223)', () => {
    const items = navigationCardItems(
      {
        title: 'Reference',
        path: '/reference',
        page: false,
        children: [
          { title: 'Configuration', path: '/reference/configuration' },
          {
            title: 'Components',
            path: '/reference/components',
            page: false,
            icon: 'lucide:component',
            children: [
              {
                title: 'Layout',
                path: '/reference/components/layout',
                page: false,
                children: [
                  {
                    title: 'DuxtHeader',
                    path: '/reference/components/layout/duxt-header'
                  }
                ]
              }
            ]
          }
        ]
      } as ContentNavigationItem,
      '/reference'
    );

    expect(items.map((item) => [item.title, item.path, item.page])).toEqual([
      ['Configuration', '/reference/configuration', undefined],
      ['Components', '/reference/components/layout/duxt-header', undefined]
    ]);
  });

  it('drops the branch’s own index page and keeps ordinary folders', () => {
    const items = navigationCardItems(
      {
        title: 'Guides',
        path: '/guides',
        children: [
          { title: 'Guides', path: '/guides' },
          { title: 'Add a body', path: '/guides/add-a-body' },
          {
            title: 'Nested',
            path: '/guides/nested',
            children: [{ title: 'Deep', path: '/guides/nested/deep' }]
          }
        ]
      } as ContentNavigationItem,
      '/guides'
    );

    expect(items.map((item) => item.path)).toEqual([
      '/guides/add-a-body',
      '/guides/nested'
    ]);
  });

  it('has nothing to show without a branch', () => {
    expect(navigationCardItems(undefined, '/guides')).toEqual([]);
  });
});

describe('overlayTranslations', () => {
  const tree = [
    {
      title: 'Get started',
      path: '/getting-started',
      children: [
        { title: 'Introduction', path: '/getting-started' },
        { title: 'Installation', path: '/getting-started/installation' }
      ]
    },
    { title: 'Concepts', path: '/concepts' }
  ];

  it('keeps every page of the original, translated or not', () => {
    const out = overlayTranslations(tree, new Map());

    // The whole point: a translation with two pages must not shrink the
    // sidebar to two entries — the rest is served by the fallback and has to
    // stay reachable.
    expect(out).toHaveLength(2);
    expect(out[0]!.children).toHaveLength(2);
  });

  it('takes the translated title where there is one', () => {
    const out = overlayTranslations(
      tree,
      new Map([['/getting-started', { title: 'Loslegen' }]])
    );

    expect(out[0]!.title).toBe('Loslegen');
    // A page with no translation keeps the original wording rather than a gap.
    expect(out[1]!.title).toBe('Concepts');
  });

  it('translates nested entries too', () => {
    const out = overlayTranslations(
      tree,
      new Map([['/getting-started/installation', { title: 'Installation DE' }]])
    );

    expect(out[0]!.children![1]!.title).toBe('Installation DE');
  });

  it('leaves a title alone when the translation has none', () => {
    const out = overlayTranslations(
      tree,
      new Map([['/concepts', { description: 'Nur die Beschreibung' }]])
    );

    expect(out[1]!.title).toBe('Concepts');
    expect(out[1]!.description).toBe('Nur die Beschreibung');
  });
});

describe('sidebarGroups', () => {
  const tree: ContentNavigationItem[] = [
    {
      title: 'Guides',
      path: '/guides',
      children: [
        { title: 'Install', path: '/guides/install' },
        { title: 'Deploy', path: '/guides/deploy' }
      ]
    },
    {
      title: 'Reference',
      path: '/reference',
      children: [{ title: 'Config', path: '/reference/config' }]
    },
    { title: 'About', path: '/about' }
  ];

  it('makes one group per section, in the order sections lists them', () => {
    const groups = sidebarGroups(tree, [
      { label: 'Reference', to: '/reference' },
      { label: 'Guides', to: '/guides' }
    ]);

    expect(groups.map((group) => group.section.label)).toEqual([
      'Reference',
      'Guides'
    ]);
    expect(groups[1]!.items.map((item) => item.path)).toEqual([
      '/guides/install',
      '/guides/deploy'
    ]);
  });

  it('keeps a section the tree has no node for as a link, and drops one without a link', () => {
    const groups = sidebarGroups(tree, [
      { label: 'OpenAPI', to: '/openapi' },
      { label: 'Menu only' },
      { label: 'Guides', to: '/guides' }
    ]);

    expect(
      groups.map((group) => [group.section.label, group.items.length])
    ).toEqual([
      ['OpenAPI', 0],
      ['Guides', 2]
    ]);
  });

  // #219: the row's menus repeat its links, and each became a group of its own.
  it('lists each place once, however often the row links it', () => {
    const groups = sidebarGroups(tree, [
      { label: 'Guides', to: '/guides' },
      { label: 'OpenAPI', to: '/openapi' },
      { label: 'Install', to: '/guides/install' },
      { label: 'Guides again', to: '/guides' },
      { label: 'Endpoint', to: '/openapi/ping' },
      { label: 'OpenAPI again', to: '/openapi' },
      { label: 'Reference', to: '/reference' }
    ]);

    expect(groups.map((group) => group.section.label)).toEqual([
      'Guides',
      'OpenAPI',
      'Endpoint',
      'Reference'
    ]);
  });

  // Review of #219: the order of the row must not decide what repeats.
  it('lists a page once when the row names it before its section', () => {
    const groups = sidebarGroups(tree, [
      { label: 'Install', to: '/guides/install' },
      { label: 'Endpoint', to: '/openapi/ping' },
      { label: 'Guides', to: '/guides' },
      { label: 'OpenAPI', to: '/openapi' }
    ]);

    expect(groups.map((group) => group.section.label)).toEqual([
      'Endpoint',
      'Guides',
      'OpenAPI'
    ]);
  });

  // Review round 2 of #219: a group that is only a link draws nothing below
  // it, so a page under its prefix is not covered by it — in either order.
  it.each([
    ['child first', ['/openapi/ping', '/openapi']],
    ['parent first', ['/openapi', '/openapi/ping']]
  ])('keeps a page under a link-only group (%s)', (_, order) => {
    const groups = sidebarGroups(
      tree,
      order.map((to) => ({ to }))
    );

    expect(groups.map((group) => group.section.to)).toEqual(order);
    expect(groups.every((group) => group.items.length === 0)).toBe(true);
  });

  it('keeps a page beside an earlier group that is not inside it', () => {
    const groups = sidebarGroups(tree, [
      { label: 'Guides', to: '/guides' },
      { label: 'Guides old', to: '/guides-old' },
      { label: 'About', to: '/about' }
    ]);

    expect(groups.map((group) => group.section.label)).toEqual([
      'Guides',
      'Guides old',
      'About'
    ]);
  });

  // A source at `/demo/openapi` arrives wrapped in a bare `/demo` folder,
  // which is not the overview's tree.
  it('keeps the section being read beside the area it is nested under', () => {
    const groups = sidebarGroups(
      [
        {
          title: 'Demo',
          path: '/demo',
          children: [
            {
              title: 'OpenAPI',
              path: '/demo/openapi',
              children: [
                { title: 'OpenAPI', path: '/demo/openapi' },
                { title: 'Ping', path: '/demo/openapi/ping' }
              ]
            }
          ]
        }
      ],
      [{ to: '/demo' }, { to: '/demo/openapi' }, { to: '/demo/bruno' }],
      '/demo/openapi'
    );

    expect(groups.map((group) => group.section.to)).toEqual([
      '/demo',
      '/demo/openapi',
      '/demo/bruno'
    ]);
    expect(groups[0]!.items).toEqual([]);
    expect(groups[1]!.items.map((item) => item.path)).toContain(
      '/demo/openapi/ping'
    );
  });

  it('makes a section that is one page a link', () => {
    const groups = sidebarGroups(tree, [{ label: 'About', to: '/about' }]);

    expect(groups).toEqual([
      { section: { label: 'About', to: '/about' }, items: [] }
    ]);
  });
});

describe('nameOverviews', () => {
  const tree = [
    { title: 'Guide', path: '/guide' },
    { title: 'Install', path: '/guide/install' },
    {
      title: 'Advanced',
      path: '/guide/advanced',
      children: [
        { title: 'Advanced', path: '/guide/advanced' },
        { title: 'Advanced', path: '/guide/advanced/more' }
      ]
    }
  ];

  it("renames a folder's own page where it repeats the heading", () => {
    const [own, install, advanced] = nameOverviews(tree, 'Overview', {
      path: '/guide',
      title: 'Guide'
    });
    expect(own!.title).toBe('Overview');
    expect(install!.title).toBe('Install');
    expect(advanced!.title).toBe('Advanced');
    expect(advanced!.children!.map((child) => child.title)).toEqual([
      'Overview',
      'Advanced'
    ]);
  });

  it('keeps the name of a decision log', () => {
    const log = { title: 'Decisions', path: '/adr', records: [] };
    expect(nameOverviews([log], 'Overview', log)).toEqual([log]);
  });

  it('keeps a title of its own, and a page with no heading above it', () => {
    expect(
      nameOverviews(tree, 'Overview', { path: '/guide', title: 'Guides' })[0]!
        .title
    ).toBe('Guide');
    expect(nameOverviews(tree, 'Overview')[0]!.title).toBe('Guide');
  });
});

/**
 * The tree is built from an original in the other Chinese script. The words
 * stand in for text of that script, in either direction.
 */
describe('withoutOriginalWords', () => {
  const original = [
    {
      title: 'Urtext folder',
      path: '/no-page',
      page: false,
      description: 'Urtext description',
      navigationGroup: 'Urtext group',
      icon: 'lucide:book',
      children: [
        {
          title: 'Urtext below',
          path: '/no-page/below',
          description: 'Urtext description'
        }
      ]
    },
    {
      title: 'Urtext folder with a page',
      path: '/page',
      children: [
        { title: 'Urtext page', path: '/page' },
        {
          title: 'Urtext deep folder',
          path: '/page/deep_er',
          page: false,
          children: [{ title: 'Urtext deep', path: '/page/deep_er/deep' }]
        }
      ]
    },
    {
      title: 'Urtext alone',
      path: '/alone',
      description: 'Urtext description',
      navigationGroup: 'Urtext group',
      navigationRank: 2
    }
  ] as ContentNavigationItem[];
  const tree = withoutOriginalWords(original);

  it('calls a folder after its path, and after its page where it has one', () => {
    expect(tree[0]).toEqual({
      title: 'No Page',
      path: '/no-page',
      page: false,
      icon: 'lucide:book',
      children: [{ title: 'Urtext below', path: '/no-page/below' }]
    });
    expect(tree[1]!.title).toBe('Urtext page');
    expect(tree[1]!.children![1]!.title).toBe('Deep Er');
  });

  it('keeps every page, in its place and by its own title', () => {
    expect(navigationPagePaths(tree)).toEqual(navigationPagePaths(original));
    expect(tree[2]).toEqual({
      title: 'Urtext alone',
      path: '/alone',
      navigationRank: 2
    });
  });

  it('leaves a translation the only description and group there is', () => {
    const [translated, , alone] = overlayTranslations(
      tree,
      translationsByPath([
        [{ path: '/alone', title: 'Alone', navigationGroup: 'Group' }],
        [{ path: '/alone', title: 'Later in the chain' }]
      ])
    );
    expect(alone).toEqual({
      title: 'Alone',
      path: '/alone',
      navigationRank: 2,
      navigationGroup: 'Group'
    });
    expect(translated!.title).toBe('No Page');
  });
});
