import type { ContentNavigationItem } from '@nuxt/content';
import { describe, expect, it } from 'vitest';
import {
  findByPath,
  flattenedNavigationPages,
  navigationCardItems,
  trailBelowPrefix
} from '../app/utils/navigation-tree';
import { nearestPages } from '../app/utils/nearest-page';
import { orderedNavigation } from '../app/utils/navigation-order';

// What a source flavor writes — `navigationRank` and `navigationGroup` — as
// the navigation reads it. The pages are shaped like a Terraform provider's,
// the flavor that first needed it (`@kirchdev/duxt-tfplugindocs`).
describe('provider page navigation metadata', () => {
  it('orders categories and synthesises alphabetical subcategory groups after direct pages', () => {
    const tree = [
      {
        title: 'Data Sources',
        navigationRank: 4,
        path: '/demo/terraform/data-sources'
      },
      {
        title: 'Resources',
        navigationRank: 3,
        path: '/demo/terraform/resources',
        children: [
          {
            title: 'Team',
            navigationRank: 3,
            path: '/demo/terraform/resources/team'
          },
          {
            title: 'Alpha',
            navigationRank: 3,
            path: '/demo/terraform/resources/alpha'
          },
          {
            title: 'User',
            navigationRank: 3,
            path: '/demo/terraform/resources/user',
            navigationGroup: 'People'
          },
          {
            title: 'Project',
            navigationRank: 3,
            path: '/demo/terraform/resources/project',
            navigationGroup: 'Work'
          },
          {
            title: 'Account',
            navigationRank: 3,
            path: '/demo/terraform/resources/account',
            navigationGroup: 'People'
          }
        ]
      },
      { title: 'Overview', navigationRank: 1, path: '/demo/terraform' },
      {
        title: 'Experimental',
        navigationRank: 10,
        path: '/demo/terraform/experimental'
      },
      { title: 'Guides', navigationRank: 2, path: '/demo/terraform/guides' }
    ] as ContentNavigationItem[];

    const result = orderedNavigation(tree);

    expect(result.map((item) => item.title)).toEqual([
      'Overview',
      'Guides',
      'Resources',
      'Data Sources',
      'Experimental'
    ]);
    expect(result[2]?.children?.map((item) => item.title)).toEqual([
      'Alpha',
      'Team',
      'People',
      'Work'
    ]);
    expect(
      result[2]?.children?.[2]?.children?.map((item) => item.title)
    ).toEqual(['Account', 'User']);
    expect(result[2]?.children?.[2]).toMatchObject({ page: false });
    expect(
      flattenedNavigationPages(result).map((item) => item.path)
    ).not.toContain('/demo/terraform/resources/__duxt-group-0');
  });

  // The synthetic groups are Vue keys, never routes, so EVERY traversal has to
  // honour the marker — a consumer that reads the tree without checking `page`
  // links to a path that 404s, and the breadcrumb also ships its trail as
  // JSON-LD. One generated tree, read by each of them.
  describe('the synthetic groups reach no consumer as a link', () => {
    const nav = orderedNavigation([
      {
        title: 'Resources',
        navigationRank: 3,
        path: '/demo/terraform/resources',
        children: [
          {
            title: 'Team',
            navigationRank: 3,
            path: '/demo/terraform/resources/team'
          },
          {
            title: 'User',
            navigationRank: 3,
            path: '/demo/terraform/resources/user',
            navigationGroup: 'People'
          }
        ]
      }
    ] as ContentNavigationItem[]);

    it('leaves the group out of the breadcrumb trail to a member page', () => {
      const trail = trailBelowPrefix(
        nav,
        '/demo/terraform/resources/user',
        '/demo/terraform'
      );

      expect(trail.map((item) => item.path)).toEqual([
        '/demo/terraform/resources',
        '/demo/terraform/resources/user'
      ]);
    });

    it('never suggests the group as a near miss on a 404', () => {
      const candidates = flattenedNavigationPages(nav).map((item) => ({
        path: item.path,
        title: item.title
      }));

      expect(
        nearestPages('/demo/terraform/resources/users', candidates).map(
          (page) => page.path
        )
      ).not.toContain('/demo/terraform/resources/__duxt-group-0');
    });

    it('shows the member pages as cards rather than the group', () => {
      const cards = navigationCardItems(
        findByPath(nav, '/demo/terraform/resources'),
        '/demo/terraform/resources'
      );

      expect(cards.map((item) => item.path)).toEqual([
        '/demo/terraform/resources/team',
        '/demo/terraform/resources/user'
      ]);
    });
  });
});
