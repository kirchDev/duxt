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
