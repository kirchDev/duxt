import { h, render } from 'vue';
import { Icon } from '#components';

/**
 * Loads the client bundle of `@nuxt/icon`, so an icon that changes later is
 * drawn at once instead of being fetched.
 *
 * In SVG mode `@nuxt/icon` loads its bundle only when it sets up an icon that
 * did not come with the page, and never when an icon's name changes. This sets
 * one up outside the document. It goes once a release of `@nuxt/icon` loads the
 * bundle for a changed name as well.
 */
export default defineNuxtPlugin({
  name: 'duxt:icon-bundle',
  setup(nuxtApp) {
    onNuxtReady(() => {
      const icon = h(Icon, { name: 'lucide:tally-1' });
      icon.appContext = nuxtApp.vueApp._context;
      const outside = document.createElement('div');
      render(icon, outside);
      render(null, outside);
    });
  }
});
