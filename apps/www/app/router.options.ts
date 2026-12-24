import type { RouterConfig } from '@nuxt/schema';
import { defineAsyncComponent, h } from 'vue';

/**
 * The header links to `/create` from every page, and Nuxt fetches the page
 * behind a visible link in advance by calling its component's loader. Behind a
 * component of its own the loader runs once a reader opens the page.
 */
export default {
  routes: (routes) =>
    routes.map((route) => {
      const { component } = route;
      if (!/^create(?:___|$)/.test(String(route.name))) return route;
      if (typeof component !== 'function') return route;
      const page = defineAsyncComponent(component as () => Promise<never>);
      return { ...route, component: { render: () => h(page) } };
    })
} satisfies RouterConfig;
