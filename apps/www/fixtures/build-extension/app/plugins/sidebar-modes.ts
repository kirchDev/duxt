/**
 * The sidebar shapes duxt.app does not use, for `check:interactive`.
 *
 * `duxt.sidebar` and `sections` are site-wide and the site renders `groups`,
 * so the other shapes need a request of their own:
 *
 * - `?fixture-sidebar=picker` — the picker;
 * - `?fixture-sidebar=fixed` — groups that cannot fold;
 * - `?fixture-sidebar=folders` — no `sections`, folders as groups, nothing to
 *   fold;
 * - `?fixture-sidebar=folders-open` — no `sections`, folders that fold;
 * - `?fixture-sidebar=single` — a picker whose second section is one page;
 * - `?fixture-sidebar=single-groups` — the same sections, as groups;
 * - `?fixture-sidebar=long` — a picker whose current label is far wider than
 *   the sidebar;
 * - `?fixture-sidebar=no-version` — groups without the layer's version at
 *   the sidebar's foot (#239);
 * - `?fixture-sidebar=log-unlisted` — groups, the decision log in none of
 *   them (#265);
 * - `?fixture-sidebar=log-off` — every decision record listed.
 *
 * Set before anything reads the config, on the server and again on the
 * client, so the page hydrates in the shape it was rendered in. This layer is
 * only part of the check build, never the deployed site.
 */
export default defineNuxtPlugin({
  name: 'duxt-fixture-sidebar-modes',
  enforce: 'pre',
  setup() {
    const mode = useRequestURL().searchParams.get('fixture-sidebar');
    const duxt = useAppConfig().duxt;
    switch (mode) {
      case 'picker':
        duxt.sidebar = { sections: 'picker' };
        break;
      case 'fixed':
        duxt.sidebar = { sections: 'groups', collapsible: false };
        break;
      case 'folders':
        duxt.sections = [];
        duxt.sidebar = { collapsible: false };
        break;
      case 'folders-open':
        duxt.sections = [];
        duxt.decisionLog = {};
        break;
      case 'single':
      case 'single-groups':
        duxt.sidebar = {
          sections: mode === 'single' ? 'picker' : 'groups'
        };
        duxt.sections = [
          { label: 'Get started', to: '/getting-started' },
          { label: 'Configuration', to: '/reference/configuration' }
        ];
        break;
      case 'no-version':
        duxt.sidebar = { sections: 'groups', poweredBy: false };
        break;
      case 'log-unlisted':
        duxt.sidebar = { sections: 'groups' };
        duxt.sections = [
          { label: 'Get started', to: '/getting-started' },
          { label: 'About duxt', to: '/about' }
        ];
        duxt.decisionLog = {};
        break;
      case 'log-off':
        duxt.sidebar = { sections: 'groups' };
        duxt.decisionLog = false;
        break;
      case 'long':
        duxt.sidebar = { sections: 'picker' };
        duxt.sections = [
          {
            label:
              'A section whose name runs far wider than the sidebar it sits in',
            to: '/getting-started'
          },
          { label: 'Writing pages', to: '/writing' }
        ];
        break;
    }
  }
});
