/**
 * The sidebar modes duxt.app does not use, for `check:interactive`.
 *
 * `duxt.sidebar` is site-wide and the site renders `groups`, so the other two
 * shapes need a request of their own: `?fixture-sidebar=picker` renders the
 * picker, `?fixture-sidebar=fixed` groups that cannot fold. Set before
 * anything reads the config, on the server and again on the client, so the
 * page hydrates in the mode it was rendered in. This layer is only part of
 * the check build, never the deployed site.
 */
export default defineNuxtPlugin({
  name: 'duxt-fixture-sidebar-modes',
  enforce: 'pre',
  setup() {
    const mode = useRequestURL().searchParams.get('fixture-sidebar');
    const sidebar =
      mode === 'picker'
        ? { sections: 'picker' as const }
        : mode === 'fixed'
          ? { sections: 'groups' as const, collapsible: false }
          : undefined;
    if (sidebar) useAppConfig().duxt.sidebar = sidebar;
  }
});
