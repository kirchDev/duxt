import type { InjectionKey, Ref } from 'vue';

/**
 * Whether the layout draws a sidebar head, for the header to read.
 *
 * Provided by the layout rather than measured: the header renders before the
 * sidebar, and it has to know on the server already whether search and the
 * version still belong to it. Nothing provides it on a page without a
 * sidebar, so such a page keeps both in the header.
 */
export const duxtSidebarHeadKey: InjectionKey<Ref<boolean>> =
  Symbol('duxt-sidebar-head');

/**
 * Whether the layout's sidebar carries the layer's version at its foot (#239),
 * for the footer to read.
 *
 * Provided by the layout for the same reason as the head: the footer renders
 * on the server too, and has to know there whether the sidebar already names
 * the layer. Only from `lg` up, where the sidebar column is drawn — below it
 * the footer keeps the line. Nothing provides it on a page without a sidebar,
 * so such a page keeps it in the footer.
 */
export const duxtSidebarFootKey: InjectionKey<Ref<boolean>> =
  Symbol('duxt-sidebar-foot');

/**
 * Whether a sidebar draws the layer's version at its foot (#239): on unless
 * the site sets `sidebar.poweredBy: false`, and only when the build knows the
 * version. One rule for `DuxtSidebarFoot`, which draws it, and for the layouts
 * that tell the footer about it, so the two never disagree.
 */
export function sidebarShowsVersion(duxt: {
  sidebar?: { poweredBy?: boolean };
  layerVersion?: string;
}): boolean {
  return duxt.sidebar?.poweredBy !== false && Boolean(duxt.layerVersion);
}
